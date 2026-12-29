"""Spanish seller speech → LiveKit Inference STT → EN text → Clara.

Percept-1 beta understands spoken English only. This bridge listens to
`factory-*` participants with Deepgram via LiveKit Inference (`language=es`),
translates finals to English with Inference LLM, then feeds Clara via
`session.generate_reply(user_input=...)`.
"""

from __future__ import annotations

import asyncio
import logging
import time
from typing import Awaitable, Callable

from livekit import rtc
from livekit.agents import AgentSession, stt
from livekit.agents.inference import LLM, STT
from livekit.agents.llm import ChatContext

logger = logging.getLogger("clara-seller-bridge")

OnUtterance = Callable[[str, str, str], Awaitable[None]]
# (english, spanish_original, speaker_identity)


def is_seller(participant: rtc.Participant) -> bool:
    ident = (participant.identity or "").lower()
    if ident.startswith("factory-"):
        return True
    try:
        import json

        if participant.metadata:
            meta = json.loads(participant.metadata)
            if isinstance(meta, dict):
                lang = str(meta.get("lang") or "").lower()
                if lang.startswith("es") or meta.get("role") == "factory":
                    return True
    except Exception:
        pass
    return False


class SellerSpeechBridge:
    """Attach Spanish STT pipelines to factory participants in the room."""

    def __init__(
        self,
        room: rtc.Room,
        session: AgentSession,
        *,
        on_utterance: OnUtterance | None = None,
    ) -> None:
        self._room = room
        self._session = session
        self._on_utterance = on_utterance or self._default_forward
        self._tasks: dict[str, asyncio.Task[None]] = {}
        self._stt = STT(model="deepgram/nova-3", language="es")
        self._llm = LLM(model="openai/gpt-4o-mini")
        self._last_forwarded: dict[str, tuple[str, float]] = {}
        self._closed = False

    def start(self) -> None:
        self._room.on("participant_connected", self._on_participant_connected)
        self._room.on("participant_disconnected", self._on_participant_disconnected)
        for p in self._room.remote_participants.values():
            self._maybe_attach(p)
        logger.info("seller speech bridge started")

    async def aclose(self) -> None:
        self._closed = True
        tasks = list(self._tasks.values())
        self._tasks.clear()
        for task in tasks:
            task.cancel()
        if tasks:
            await asyncio.gather(*tasks, return_exceptions=True)
        await self._stt.aclose()
        await self._llm.aclose()

    def _on_participant_connected(self, participant: rtc.RemoteParticipant) -> None:
        self._maybe_attach(participant)

    def _on_participant_disconnected(self, participant: rtc.RemoteParticipant) -> None:
        task = self._tasks.pop(participant.identity, None)
        if task is not None:
            task.cancel()

    def _maybe_attach(self, participant: rtc.Participant) -> None:
        if self._closed or not is_seller(participant):
            return
        ident = participant.identity
        if ident in self._tasks and not self._tasks[ident].done():
            return
        self._tasks[ident] = asyncio.create_task(
            self._run_seller(participant),
            name=f"seller-stt-{ident}",
        )

    async def _run_seller(self, participant: rtc.Participant) -> None:
        ident = participant.identity
        logger.info("attaching Spanish STT bridge to %s", ident)
        audio: rtc.AudioStream | None = None
        speech: stt.RecognizeStream | None = None
        try:
            # Wait briefly for mic publication on late joiners.
            for _ in range(40):
                pubs = [
                    pub
                    for pub in participant.track_publications.values()
                    if pub.kind == rtc.TrackKind.KIND_AUDIO
                    and pub.source == rtc.TrackSource.SOURCE_MICROPHONE
                ]
                if pubs:
                    break
                await asyncio.sleep(0.25)

            audio = rtc.AudioStream.from_participant(
                participant=participant,
                track_source=rtc.TrackSource.SOURCE_MICROPHONE,
                sample_rate=16000,
                num_channels=1,
            )
            speech = self._stt.stream(language="es")

            async def pump_audio() -> None:
                assert audio is not None and speech is not None
                async for event in audio:
                    if self._closed:
                        break
                    speech.push_frame(event.frame)

            async def read_finals() -> None:
                assert speech is not None
                async for event in speech:
                    if event.type != stt.SpeechEventType.FINAL_TRANSCRIPT:
                        continue
                    if not event.alternatives:
                        continue
                    spanish = (event.alternatives[0].text or "").strip()
                    if len(spanish) < 2:
                        continue
                    if self._is_duplicate(ident, spanish):
                        continue
                    try:
                        english = await self._translate_es_to_en(spanish)
                    except Exception:
                        logger.exception("ES→EN translation failed for %s", ident)
                        continue
                    if not english.strip():
                        continue
                    logger.info(
                        "seller[%s] ES→EN: %r → %r",
                        ident,
                        spanish,
                        english,
                    )
                    try:
                        await self._on_utterance(english, spanish, ident)
                    except Exception:
                        logger.exception("failed forwarding seller utterance")

            await asyncio.gather(pump_audio(), read_finals())
        except asyncio.CancelledError:
            raise
        except Exception:
            logger.exception("seller STT bridge ended for %s", ident)
        finally:
            if speech is not None:
                try:
                    speech.end_input()
                except Exception:
                    pass
                await speech.aclose()
            if audio is not None:
                await audio.aclose()
            self._tasks.pop(ident, None)
            logger.info("detached Spanish STT bridge from %s", ident)

    def _is_duplicate(self, identity: str, text: str) -> bool:
        key = text.casefold()
        prev = self._last_forwarded.get(identity)
        now = time.monotonic()
        if prev and prev[0] == key and (now - prev[1]) < 4.0:
            return True
        self._last_forwarded[identity] = (key, now)
        return False

    async def _translate_es_to_en(self, spanish: str) -> str:
        ctx = ChatContext.empty()
        ctx.add_message(
            role="system",
            content=(
                "You convert Spanish seller speech into clear English for a "
                "negotiation facilitator. If the input is already English, "
                "return it unchanged. Otherwise translate to English. "
                "Return only the English text — no quotes or preamble. "
                "Keep currency amounts, unit counts, and payment terms "
                "(e.g. Net 30, £20, 1000 units) unchanged in form."
            ),
        )
        ctx.add_message(role="user", content=spanish)
        response = await self._llm.chat(chat_ctx=ctx).collect()
        return (response.text or "").strip() or spanish

    async def _default_forward(
        self, english: str, spanish: str, speaker_identity: str
    ) -> None:
        await self._session.generate_reply(
            user_input=(
                f"[Spanish seller speaking — auto-translated to English]\n"
                f"Speaker: {speaker_identity}\n"
                f"Original (ES): {spanish}\n"
                f"Translation (EN): {english}"
            ),
            instructions=(
                "The Spanish seller just spoke. Their words were transcribed and "
                "translated into English above. Respond as the facilitator: "
                "acknowledge their point, relate it to the on-screen quotation "
                "when relevant, and keep mediating. Speak English. Be brief."
            ),
        )
