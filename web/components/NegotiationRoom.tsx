"use client";

import {
  LiveKitRoom,
  RoomAudioRenderer,
  useConnectionState,
  useDataChannel,
  useLocalParticipant,
  useRoomContext,
  useTracks,
  VideoTrack,
} from "@livekit/components-react";
import { ConnectionState, RoomEvent, Track } from "livekit-client";
import { useCallback, useEffect, useMemo, useState } from "react";

import { PRODUCT_NAME, SCENARIO_BLURB } from "@/lib/brand";
import { INITIAL_DEAL, type DealState } from "@/lib/deal";
import { FactoryQuote } from "./FactoryQuote";
import { PitchDemo } from "./PitchDemo";
import { TermsBoard } from "./TermsBoard";

type TokenPayload = {
  token: string;
  url: string;
  room: string;
  identity: string;
};

function DealSync({ onDeal }: { onDeal: (deal: DealState) => void }) {
  useDataChannel("klara.deal", (msg) => {
    try {
      const text = new TextDecoder().decode(msg.payload);
      const data = JSON.parse(text) as { type?: string; deal?: DealState };
      if (data.type === "deal_state" && data.deal) {
        onDeal(data.deal);
      }
    } catch {
      // ignore malformed packets
    }
  });
  return null;
}

function SessionChrome({
  deal,
  setDeal,
  showQuote,
  setShowQuote,
}: {
  deal: DealState;
  setDeal: (d: DealState) => void;
  showQuote: boolean;
  setShowQuote: (v: boolean) => void;
}) {
  const room = useRoomContext();
  const connection = useConnectionState();
  const { localParticipant } = useLocalParticipant();
  const tracks = useTracks([
    Track.Source.Camera,
    Track.Source.ScreenShare,
    Track.Source.Microphone,
  ]);

  const screenShare = tracks.find(
    (t) => t.source === Track.Source.ScreenShare && t.participant.isLocal,
  );
  const camera = tracks.find(
    (t) => t.source === Track.Source.Camera && t.participant.isLocal,
  );
  const remoteVideo = tracks.find(
    (t) =>
      !t.participant.isLocal &&
      (t.source === Track.Source.Camera || t.source === Track.Source.ScreenShare),
  );

  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [captions, setCaptions] = useState<string[]>([]);

  useEffect(() => {
    const onTranscript = (
      segments: { text?: string; final?: boolean }[],
    ) => {
      const finals = segments
        .filter((s) => s.final && s.text?.trim())
        .map((s) => s.text!.trim());
      if (finals.length) {
        setCaptions((prev) => [...prev, ...finals].slice(-8));
      }
    };
    room.on(RoomEvent.TranscriptionReceived, onTranscript);
    return () => {
      room.off(RoomEvent.TranscriptionReceived, onTranscript);
    };
  }, [room]);

  const toggleMic = useCallback(async () => {
    const next = !micOn;
    await localParticipant.setMicrophoneEnabled(next);
    setMicOn(next);
  }, [localParticipant, micOn]);

  const toggleCam = useCallback(async () => {
    const next = !camOn;
    await localParticipant.setCameraEnabled(next);
    setCamOn(next);
  }, [camOn, localParticipant]);

  const toggleShare = useCallback(async () => {
    const next = !sharing;
    await localParticipant.setScreenShareEnabled(next);
    setSharing(next);
  }, [localParticipant, sharing]);

  const status = useMemo(() => {
    if (connection === ConnectionState.Connected) return "Live";
    if (connection === ConnectionState.Connecting) return "Connecting…";
    return "Offline";
  }, [connection]);

  return (
    <div className="session-grid">
      <DealSync onDeal={setDeal} />
      <RoomAudioRenderer />

      <header className="session-top">
        <div>
          <p className="brand-mark">{PRODUCT_NAME}</p>
          <p className="scenario-line">{SCENARIO_BLURB}</p>
        </div>
        <span className="live-pill" data-live={connection === ConnectionState.Connected}>
          {status}
        </span>
      </header>

      <div className="session-main">
        <section className="stage">
          <div className="stage__video">
            {screenShare ? (
              <VideoTrack trackRef={screenShare} className="fill-video" />
            ) : remoteVideo ? (
              <VideoTrack trackRef={remoteVideo} className="fill-video" />
            ) : camera ? (
              <VideoTrack trackRef={camera} className="fill-video" />
            ) : (
              <div className="stage__empty">
                <p>Share the factory quotation so {PRODUCT_NAME} can see it.</p>
                <button type="button" className="btn-primary" onClick={toggleShare}>
                  Share screen
                </button>
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => setShowQuote(true)}
                >
                  Or show sample quote in panel
                </button>
              </div>
            )}
          </div>

          <div className="controls">
            <button type="button" onClick={toggleMic} data-on={micOn}>
              {micOn ? "Mic on" : "Mic off"}
            </button>
            <button type="button" onClick={toggleCam} data-on={camOn}>
              {camOn ? "Camera on" : "Camera off"}
            </button>
            <button type="button" onClick={toggleShare} data-on={sharing}>
              {sharing ? "Stop share" : "Share quote"}
            </button>
            <button type="button" onClick={() => setShowQuote(!showQuote)}>
              {showQuote ? "Hide quote panel" : "Show quote panel"}
            </button>
          </div>

          {captions.length > 0 && (
            <div className="captions" aria-live="polite">
              {captions.map((line, i) => (
                <p key={`${line}-${i}`}>{line}</p>
              ))}
            </div>
          )}
        </section>

        <aside className="side-rail">
          {showQuote ? <FactoryQuote /> : null}
          <TermsBoard deal={deal} />
        </aside>
      </div>
    </div>
  );
}

export function NegotiationRoom() {
  const [tokenInfo, setTokenInfo] = useState<TokenPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [deal, setDeal] = useState<DealState>(INITIAL_DEAL);
  const [showQuote, setShowQuote] = useState(true);
  const [pitchDemo, setPitchDemo] = useState(false);

  if (pitchDemo) {
    return <PitchDemo onExit={() => setPitchDemo(false)} />;
  }

  const start = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/token");
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Could not mint LiveKit token");
      }
      setTokenInfo(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to start");
    } finally {
      setLoading(false);
    }
  }, []);

  if (!tokenInfo) {
    return (
      <main className="welcome">
        <div className="welcome__atmosphere" aria-hidden />
        <div className="welcome__copy">
          <p className="brand-mark brand-mark--hero">{PRODUCT_NAME}</p>
          <h1>Negotiate direct with the factory.</h1>
          <p className="lede">
            A UK buyer and a China manufacturer on one call — no importer in the
            middle. {PRODUCT_NAME} joins as a neutral third party: it hears the
            discussion, sees the quotation, and helps both sides land clear
            terms.
          </p>
          <ul className="why-list">
            <li>Skip middlemen — go straight to the source</li>
            <li>Catch quote vs verbal mismatches live</li>
            <li>Walk away with a bilingual draft of agreed terms</li>
          </ul>
          <div className="welcome__actions">
            <button
              type="button"
              className="btn-primary btn-primary--lg"
              onClick={() => setPitchDemo(true)}
              data-testid="watch-pitch-demo"
            >
              Watch pitch demo
            </button>
            <button
              type="button"
              className="btn-secondary btn-primary--lg"
              onClick={start}
              disabled={loading}
            >
              {loading ? "Joining…" : "Live negotiation"}
            </button>
          </div>
          {error ? <p className="error-line">{error}</p> : null}
          <p className="fine-print">
            Pitch demo plays the full UK↔China deal with Mazed in ~45s. Live
            negotiation needs the Mac agent (`python agent.py dev`).
          </p>
        </div>
        <div className="welcome__quote">
          <FactoryQuote />
        </div>
      </main>
    );
  }

  return (
    <LiveKitRoom
      token={tokenInfo.token}
      serverUrl={tokenInfo.url}
      connect
      audio
      video={false}
      className="room-root"
      onDisconnected={() => setTokenInfo(null)}
    >
      <SessionChrome
        deal={deal}
        setDeal={setDeal}
        showQuote={showQuote}
        setShowQuote={setShowQuote}
      />
    </LiveKitRoom>
  );
}
