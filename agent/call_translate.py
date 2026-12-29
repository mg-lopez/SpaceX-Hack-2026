"""Bidirectional Spanish ↔ English live translation for a two-person call.

Each human microphone is translated into the other person's language with
LiveKit Inference speech-to-speech (`google/gemini-4-live-translate`).
Translated audio is published as `{source_track_sid}-{lang}` so each client
can play the track in its own language and mute the original opposite-language
microphone.

Clara speaks English. When a Spanish listener is in the room, her local audio
is translated to Spanish on a separate track.
"""

from __future__ import annotations

import asyncio
import json
import logging
from collections.abc import Awaitable, Callable
from dataclasses import dataclass, field

from livekit import rtc
from livekit.agents import inference

logger = logging.getLogger("clara-translate")

LANGS = ("en", "es")
TRANSLATE_MODEL = "google/gemini-4-live-translate"

OnHeard = Callable[[str, str, str], Awaitable[None]]
# (speaker_identity, language, transcript)


def normalize_lang(raw: str | None) -> str | None:
    if not raw:
        return None
    value = raw.strip().lower().replace("_", "-")
    if value.startswith("es"):
        return "es"
    if value.startswith("en"):
        return "en"
    return None


def participant_lang(participant: rtc.Participant) -> str:
    """Language this participant speaks and wants to hear."""
    meta_lang = None
    try:
        if participant.metadata:
            meta = json.loads(participant.metadata)
            if isinstance(meta, dict):
                meta_lang = normalize_lang(str(meta.get("lang") or ""))
                role = str(meta.get("role") or "")
                if meta_lang is None and role == "factory":
                    meta_lang = "es"
                if meta_lang is None and role == "buyer":
                    meta_lang = "en"
    except Exception:
        meta_lang = None
    if meta_lang:
        return meta_lang
    ident = (participant.identity or "").lower()
    if ident.startswith("factory-"):
        return "es"
    return "en"


def is_human(participant: rtc.Participant) -> bool:
    ident = (participant.identity or "").lower()
    if ident.startswith("agent-"):
        return False
    kind = getattr(participant, "kind", None)
    kind_name = str(kind).lower() if kind is not None else ""
    if "agent" in kind_name:
        return False
    kind_value = getattr(kind, "value", kind)
    if kind_value == rtc.ParticipantKind.PARTICIPANT_KIND_AGENT:
        return False
    return True


def translated_track_name(source_sid: str, language: str) -> str:
    return f"{source_sid}-{language}"


def target_languages_for(speaker_lang: str, listener_langs: set[str]) -> set[str]:
    """Languages the speaker must be translated into."""
    return {lang for lang in listener_langs if lang != speaker_lang and lang in LANGS}


@dataclass
class _Pipe:
    task: asyncio.Task[None]
    model: inference.TranslationModel | None = None
    publication_sid: str | None = None
    source: rtc.AudioSource | None = None
    extras: list[asyncio.Task[None]] = field(default_factory=list)


class CallTranslator:
    """Keep one translation pipe per speaker microphone and target language."""

    def __init__(
        self,
        room: rtc.Room,
        *,
        on_heard: OnHeard | None = None,
    ) -> None:
        self._room = room
        self._on_heard = on_heard
        self._pipes: dict[tuple[str, str], _Pipe] = {}
        self._clara_task: asyncio.Task[None] | None = None
        self._clara_model: inference.TranslationModel | None = None
        self._clara_session = None
        self._clara_source: rtc.AudioSource | None = None
        self._clara_publication: rtc.LocalTrackPublication | None = None
        self._lock = asyncio.Lock()
        self._closed = False
        self._reconcile_task: asyncio.Task[None] | None = None

    def start(self) -> None:
        self._room.on("participant_connected", self._schedule_reconcile)
        self._room.on("participant_disconnected", self._schedule_reconcile)
        self._room.on("participant_metadata_changed", self._schedule_reconcile)
        self._room.on("track_published", self._schedule_reconcile)
        self._room.on("track_unpublished", self._schedule_reconcile)
        self._room.on("local_track_published", self._schedule_reconcile)
        self._schedule_reconcile()
        logger.info("call translator started")

    async def aclose(self) -> None:
        self._closed = True
        self._room.off("participant_connected", self._schedule_reconcile)
        self._room.off("participant_disconnected", self._schedule_reconcile)
        self._room.off("participant_metadata_changed", self._schedule_reconcile)
        self._room.off("track_published", self._schedule_reconcile)
        self._room.off("track_unpublished", self._schedule_reconcile)
        self._room.off("local_track_published", self._schedule_reconcile)
        if self._reconcile_task is not None:
            self._reconcile_task.cancel()
        await self._stop_clara()
        keys = list(self._pipes)
        for key in keys:
            await self._stop_pipe(key)

    def _schedule_reconcile(self, *_args: object) -> None:
        if self._closed:
            return
        if self._reconcile_task is not None and not self._reconcile_task.done():
            return
        self._reconcile_task = asyncio.create_task(
            self._reconcile_soon(), name="clara-translate-reconcile"
        )

    async def _reconcile_soon(self) -> None:
        await asyncio.sleep(0.15)
        try:
            await self.reconcile()
        except Exception:
            logger.exception("translation reconcile failed")

    async def reconcile(self) -> None:
        async with self._lock:
            if self._closed:
                return
            humans = [
                p for p in self._room.remote_participants.values() if is_human(p)
            ]
            langs = {p.identity: participant_lang(p) for p in humans}
            needed: set[tuple[str, str]] = set()
            for speaker in humans:
                others = {
                    langs[other.identity]
                    for other in humans
                    if other.identity != speaker.identity
                }
                for target in target_languages_for(langs[speaker.identity], others):
                    needed.add((speaker.identity, target))

            for key in list(self._pipes):
                pipe = self._pipes[key]
                if key not in needed or pipe.task.done():
                    await self._stop_pipe(key)

            for identity, target in needed:
                if (identity, target) in self._pipes:
                    continue
                logger.info("translating %s → %s", identity, target)
                task = asyncio.create_task(
                    self._run_human(identity, target),
                    name=f"xlat-{identity}-{target}",
                )
                self._pipes[(identity, target)] = _Pipe(task=task)

            spanish_listener = any(lang == "es" for lang in langs.values())
            if spanish_listener:
                self._ensure_clara_translation()
            else:
                await self._stop_clara()

    async def _stop_pipe(self, key: tuple[str, str]) -> None:
        pipe = self._pipes.pop(key, None)
        if pipe is None:
            return
        pipe.task.cancel()
        for extra in pipe.extras:
            extra.cancel()
        try:
            await pipe.task
        except (asyncio.CancelledError, Exception):
            pass
        if pipe.publication_sid:
            try:
                await self._room.local_participant.unpublish_track(pipe.publication_sid)
            except Exception:
                logger.exception("failed unpublishing %s", key)
        if pipe.source is not None:
            try:
                await pipe.source.aclose()
            except Exception:
                pass
        if pipe.model is not None:
            try:
                await pipe.model.aclose()
            except Exception:
                pass

    def _mic_track(self, identity: str) -> tuple[str, rtc.Track] | None:
        participant = self._room.remote_participants.get(identity)
        if participant is None:
            return None
        for publication in participant.track_publications.values():
            if publication.kind != rtc.TrackKind.KIND_AUDIO:
                continue
            if publication.source not in (
                rtc.TrackSource.SOURCE_MICROPHONE,
                rtc.TrackSource.SOURCE_UNKNOWN,
            ):
                continue
            track = publication.track
            if track is None:
                continue
            return publication.sid, track
        return None

    async def _publish_frames(
        self,
        track_name: str,
        model_session: object,
        pipe: _Pipe | None,
    ) -> None:
        source: rtc.AudioSource | None = None
        async for ev in model_session.audio_stream:  # type: ignore[attr-defined]
            frame = getattr(ev, "frame", None)
            if frame is None:
                continue
            if source is None:
                source = rtc.AudioSource(frame.sample_rate, frame.num_channels)
                local_track = rtc.LocalAudioTrack.create_audio_track(track_name, source)
                publication = await self._room.local_participant.publish_track(
                    local_track,
                    rtc.TrackPublishOptions(source=rtc.TrackSource.SOURCE_MICROPHONE),
                )
                if pipe is not None:
                    pipe.source = source
                    pipe.publication_sid = publication.sid
                logger.info("published translation track %s", track_name)
            await source.capture_frame(frame)

    async def _run_human(self, identity: str, target: str) -> None:
        audio: rtc.AudioStream | None = None
        player: asyncio.Task[None] | None = None
        model: inference.TranslationModel | None = None
        model_session = None
        pipe = self._pipes.get((identity, target))
        try:
            mic = None
            for _ in range(50):
                mic = self._mic_track(identity)
                if mic is not None:
                    break
                await asyncio.sleep(0.2)
            if mic is None:
                logger.warning("no microphone for %s", identity)
                return
            source_sid, track = mic
            track_name = translated_track_name(source_sid, target)
            model = inference.TranslationModel(TRANSLATE_MODEL, target_language=target)
            model_session = model.session()
            if pipe is not None:
                pipe.model = model

            def _on_input(ev: object) -> None:
                if not bool(getattr(ev, "is_final", False)):
                    return
                text = str(getattr(ev, "text", "") or "").strip()
                if not text or self._on_heard is None:
                    return
                language = str(getattr(ev, "language", "") or "")
                asyncio.create_task(self._on_heard(identity, language, text))

            def _on_output(ev: object) -> None:
                if not bool(getattr(ev, "is_final", False)):
                    return
                text = str(getattr(ev, "text", "") or "").strip()
                if text:
                    logger.info("translated %s → %s: %r", identity, target, text)

            model_session.on("input_transcript", _on_input)
            model_session.on("output_transcript", _on_output)

            player = asyncio.create_task(
                self._publish_frames(track_name, model_session, pipe),
                name=f"play-{track_name}",
            )
            if pipe is not None:
                pipe.extras.append(player)

            audio = rtc.AudioStream.from_track(
                track=track,
                sample_rate=24000,
                num_channels=1,
            )
            logger.info("translation ready %s → %s track=%s", identity, target, track_name)
            async for event in audio:
                if self._closed:
                    break
                model_session.push_audio(event.frame)
        except asyncio.CancelledError:
            raise
        except Exception:
            logger.exception("translation pipe ended for %s → %s", identity, target)
        finally:
            if player is not None:
                player.cancel()
                try:
                    await player
                except (asyncio.CancelledError, Exception):
                    pass
            if audio is not None:
                await audio.aclose()
            if model_session is not None:
                try:
                    await model_session.aclose()
                except Exception:
                    pass
            if model is not None:
                try:
                    await model.aclose()
                except Exception:
                    pass

    def _ensure_clara_translation(self) -> None:
        if self._clara_task is not None and not self._clara_task.done():
            return
        self._clara_task = asyncio.create_task(
            self._run_clara_translation(), name="clara-translate-self"
        )

    async def _stop_clara(self) -> None:
        task = self._clara_task
        self._clara_task = None
        if task is not None:
            task.cancel()
            try:
                await task
            except (asyncio.CancelledError, Exception):
                pass
        if self._clara_session is not None:
            try:
                await self._clara_session.aclose()
            except Exception:
                logger.exception("failed closing Clara translation session")
            self._clara_session = None
        if self._clara_model is not None:
            try:
                await self._clara_model.aclose()
            except Exception:
                pass
            self._clara_model = None
        if self._clara_publication is not None:
            try:
                await self._room.local_participant.unpublish_track(
                    self._clara_publication.sid
                )
            except Exception:
                logger.exception("failed unpublishing Clara translation track")
            self._clara_publication = None
        if self._clara_source is not None:
            try:
                await self._clara_source.aclose()
            except Exception:
                pass
            self._clara_source = None

    def _local_audio_track(self) -> tuple[str, rtc.Track] | None:
        for publication in self._room.local_participant.track_publications.values():
            if publication.kind != rtc.TrackKind.KIND_AUDIO:
                continue
            name = publication.name or ""
            if name.endswith("-es") or name.endswith("-en"):
                continue
            track = publication.track
            if track is None:
                continue
            return publication.sid, track
        return None

    async def _run_clara_translation(self) -> None:
        logger.info("starting Spanish translation of Clara's speech")
        audio: rtc.AudioStream | None = None
        reader: asyncio.Task[None] | None = None
        try:
            local = None
            for _ in range(50):
                local = self._local_audio_track()
                if local is not None:
                    break
                await asyncio.sleep(0.2)
            if local is None:
                logger.warning("Clara audio track not published; skip Spanish translation")
                return

            source_sid, track = local
            model = inference.TranslationModel(TRANSLATE_MODEL, target_language="es")
            model_session = model.session()
            self._clara_model = model
            self._clara_session = model_session

            async def play_output() -> None:
                source: rtc.AudioSource | None = None
                async for ev in model_session.audio_stream:
                    frame = getattr(ev, "frame", None)
                    if frame is None:
                        continue
                    if source is None:
                        source = rtc.AudioSource(frame.sample_rate, frame.num_channels)
                        local_track = rtc.LocalAudioTrack.create_audio_track(
                            translated_track_name(source_sid, "es"),
                            source,
                        )
                        publication = await self._room.local_participant.publish_track(
                            local_track,
                            rtc.TrackPublishOptions(
                                source=rtc.TrackSource.SOURCE_MICROPHONE
                            ),
                        )
                        self._clara_source = source
                        self._clara_publication = publication
                        logger.info(
                            "published Clara Spanish track %s",
                            publication.name or translated_track_name(source_sid, "es"),
                        )
                    await source.capture_frame(frame)

            reader = asyncio.create_task(play_output(), name="clara-es-playout")
            audio = rtc.AudioStream.from_track(
                track=track,
                sample_rate=24000,
                num_channels=1,
            )
            async for event in audio:
                if self._closed:
                    break
                model_session.push_audio(event.frame)
        except asyncio.CancelledError:
            raise
        except Exception:
            logger.exception("Clara Spanish translation ended")
        finally:
            if reader is not None:
                reader.cancel()
                try:
                    await reader
                except (asyncio.CancelledError, Exception):
                    pass
            if audio is not None:
                await audio.aclose()
