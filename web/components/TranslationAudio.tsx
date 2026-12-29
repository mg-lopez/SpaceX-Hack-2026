"use client";

import { useRoomContext } from "@livekit/components-react";
import {
  ParticipantKind,
  RoomEvent,
  Track,
  type RemoteParticipant,
  type RemoteTrackPublication,
} from "livekit-client";
import { useEffect } from "react";

import {
  langFromParticipant,
  translatedTrackLang,
  type CallLang,
} from "@/lib/languages";

function isAgentParticipant(p: RemoteParticipant): boolean {
  if (p.isAgent) return true;
  if (p.kind === ParticipantKind.AGENT) return true;
  return /^(agent-|klara-|clara-)/i.test(p.identity);
}

function shouldSubscribe(
  participant: RemoteParticipant,
  publication: RemoteTrackPublication,
  myLang: CallLang,
): boolean {
  const translated = translatedTrackLang(publication.trackName);
  if (translated) return translated === myLang;

  if (isAgentParticipant(participant)) {
    // Clara speaks English. Spanish listeners take her Spanish translation track.
    return myLang === "en";
  }

  // Same language: hear the original microphone. Otherwise wait for translation.
  return langFromParticipant(participant) === myLang;
}

/** Play only the audio this listener should hear: originals in their language, or translations. */
export function TranslationAudio({ lang }: { lang: CallLang }) {
  const room = useRoomContext();

  useEffect(() => {
    const apply = () => {
      for (const participant of room.remoteParticipants.values()) {
        for (const publication of participant.trackPublications.values()) {
          if (publication.kind !== Track.Kind.Audio) continue;
          const want = shouldSubscribe(participant, publication, lang);
          if (publication.isSubscribed !== want) {
            publication.setSubscribed(want);
          }
        }
      }
    };

    apply();
    const events = [
      RoomEvent.TrackPublished,
      RoomEvent.TrackUnpublished,
      RoomEvent.TrackSubscribed,
      RoomEvent.ParticipantConnected,
      RoomEvent.ParticipantDisconnected,
      RoomEvent.ParticipantMetadataChanged,
      RoomEvent.ConnectionStateChanged,
    ] as const;
    for (const event of events) room.on(event, apply);
    const timer = window.setInterval(apply, 1000);
    return () => {
      window.clearInterval(timer);
      for (const event of events) room.off(event, apply);
    };
  }, [lang, room]);

  return null;
}
