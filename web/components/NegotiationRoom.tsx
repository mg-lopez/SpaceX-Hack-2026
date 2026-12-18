"use client";

import {
  LiveKitRoom,
  RoomAudioRenderer,
  useConnectionState,
  useDataChannel,
  useLocalParticipant,
  useParticipants,
  useRoomContext,
  useTracks,
  VideoTrack,
} from "@livekit/components-react";
import {
  ConnectionState,
  ParticipantKind,
  RoomEvent,
  Track,
} from "livekit-client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { PRODUCT_NAME, SCENARIO_BLURB } from "@/lib/brand";
import {
  CUE_LINES,
  ROLE_META,
  SPEAK_LINES,
  type Role,
} from "@/lib/briefings";
import { INITIAL_DEAL, type DealState } from "@/lib/deal";
import { FactoryQuote } from "./FactoryQuote";
import { PitchDemo } from "./PitchDemo";
import { RoleAvatar } from "./RoleAvatar";
import { TermsBoard } from "./TermsBoard";

type TokenPayload = {
  token: string;
  url: string;
  room: string;
  identity: string;
  role?: Role;
  meetingCode?: string | null;
  agentName?: string;
  dispatchTicket?: string | null;
};

function DealSync({ onDeal }: { onDeal: (deal: DealState) => void }) {
  useDataChannel("clara.deal", (msg) => {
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
  // Back-compat with earlier demos still publishing klara.deal
  useDataChannel("klara.deal", (msg) => {
    try {
      const text = new TextDecoder().decode(msg.payload);
      const data = JSON.parse(text) as { type?: string; deal?: DealState };
      if (data.type === "deal_state" && data.deal) {
        onDeal(data.deal);
      }
    } catch {
      // ignore
    }
  });
  return null;
}

function participantRole(p: {
  identity: string;
  name?: string;
  metadata?: string;
  isAgent?: boolean;
  kind?: ParticipantKind | number;
}): Role | "klara" | "other" {
  if (
    p.isAgent ||
    p.kind === ParticipantKind.AGENT ||
    // Older clients may only expose numeric kind
    (typeof p.kind === "number" && p.kind === 4)
  ) {
    return "klara";
  }
  try {
    if (p.metadata) {
      const meta = JSON.parse(p.metadata) as { role?: string };
      if (meta.role === "buyer" || meta.role === "factory") return meta.role;
    }
  } catch {
    // ignore
  }
  if (p.identity.startsWith("buyer-")) return "buyer";
  if (p.identity.startsWith("factory-")) return "factory";
  if (/agent|klara|clara|percept|mazed|facilitator/i.test(p.identity + (p.name || ""))) {
    return "klara";
  }
  return "other";
}

function SessionChrome({
  deal,
  setDeal,
  showQuote,
  setShowQuote,
  role,
  meetingCode,
  roomName,
  agentName,
  dispatchTicket,
  hostKey,
}: {
  deal: DealState;
  setDeal: (d: DealState) => void;
  showQuote: boolean;
  setShowQuote: (v: boolean) => void;
  role: Role;
  meetingCode?: string | null;
  roomName: string;
  agentName?: string;
  dispatchTicket?: string | null;
  hostKey?: string;
}) {
  const room = useRoomContext();
  const connection = useConnectionState();
  const { localParticipant } = useLocalParticipant();
  const participants = useParticipants();
  const tracks = useTracks([
    Track.Source.Camera,
    Track.Source.ScreenShare,
    Track.Source.Microphone,
  ]);

  const screenShare = tracks.find((t) => t.source === Track.Source.ScreenShare);
  const cameraTracks = tracks.filter((t) => t.source === Track.Source.Camera);

  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [captions, setCaptions] = useState<string[]>([]);
  const [summonState, setSummonState] = useState<
    "idle" | "summoning" | "ok" | "error"
  >("idle");
  const [summonError, setSummonError] = useState<string | null>(null);
  const autoSummoned = useRef(false);

  useEffect(() => {
    const onTranscript = (segments: { text?: string; final?: boolean }[]) => {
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

  const people = useMemo(() => {
    const list = participants.map((p) => ({
      id: p.identity,
      name: p.name || p.identity,
      role: participantRole(p),
      isLocal: p.isLocal,
    }));
    if (!list.some((p) => p.isLocal)) {
      list.unshift({
        id: localParticipant.identity,
        name: localParticipant.name || ROLE_META[role].title,
        role,
        isLocal: true,
      });
    }
    return list;
  }, [participants, localParticipant, role]);

  const claraInCall = people.some((p) => p.role === "klara");

  const summonClara = useCallback(async () => {
    if (!dispatchTicket) {
      setSummonState("error");
      setSummonError("Only the meeting host can summon Clara.");
      return;
    }
    setSummonState("summoning");
    setSummonError(null);
    try {
      const headers: Record<string, string> = {
        "content-type": "application/json",
      };
      if (hostKey) headers["x-clara-host-key"] = hostKey;
      const res = await fetch("/api/dispatch", {
        method: "POST",
        headers,
        credentials: "include",
        body: JSON.stringify({ room: roomName, ticket: dispatchTicket }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Could not summon Clara");
      }
      setSummonState("ok");
    } catch (e) {
      setSummonState("error");
      setSummonError(e instanceof Error ? e.message : "Summon failed");
    }
  }, [dispatchTicket, hostKey, roomName]);

  // Auto-summon once if Clara has not joined shortly after connect (host only).
  useEffect(() => {
    if (connection !== ConnectionState.Connected) return;
    if (!dispatchTicket) return;
    if (claraInCall || autoSummoned.current) return;
    const t = window.setTimeout(() => {
      if (autoSummoned.current) return;
      autoSummoned.current = true;
      void summonClara();
    }, 4500);
    return () => window.clearTimeout(t);
  }, [claraInCall, connection, dispatchTicket, summonClara]);

  return (
    <div className="session-grid">
      <DealSync onDeal={setDeal} />
      <RoomAudioRenderer />

      <header className="session-top">
        <div>
          <p className="brand-mark">{PRODUCT_NAME}</p>
          <p className="scenario-line">
            {SCENARIO_BLURB}
            {meetingCode ? ` · code ${meetingCode}` : ""}
          </p>
        </div>
        <span
          className="live-pill"
          data-live={connection === ConnectionState.Connected}
        >
          {status}
        </span>
      </header>

      <div className="session-main">
        <section className="stage">
          <div className="stage__video call-stage">
            <div className="call-avatars">
              {(["buyer", "klara", "factory"] as const).map((slot) => {
                const person = people.find((p) => p.role === slot);
                const cam = cameraTracks.find(
                  (t) =>
                    t.participant.identity === person?.id ||
                    (slot === role && t.participant.isLocal),
                );
                return (
                  <div key={slot} className="call-seat" data-role={slot}>
                    {cam ? (
                      <VideoTrack trackRef={cam} className="seat-video" />
                    ) : (
                      <RoleAvatar
                        role={slot === "klara" ? "klara" : slot}
                        size={88}
                        active={Boolean(person) || (slot === "klara" && claraInCall)}
                        speaking={slot === "klara" && claraInCall && !cam}
                      />
                    )}
                    <p>
                      {slot === "klara"
                        ? `${PRODUCT_NAME} · Mazed`
                        : person?.name ||
                          (slot === "buyer"
                            ? "English Buyer"
                            : "Spanish Seller")}
                    </p>
                    <em>
                      {slot === "klara"
                        ? person
                          ? "In call"
                          : summonState === "summoning"
                            ? "Summoning…"
                            : "Joining…"
                        : person
                          ? person.isLocal
                            ? "You"
                            : "Connected"
                          : "Waiting…"}
                    </em>
                  </div>
                );
              })}
            </div>

            {screenShare ? (
              <VideoTrack trackRef={screenShare} className="share-video" />
            ) : (
              <div className="stage__hint">
                <p>
                  Keep the quotation visible (panel or screen share) so Mazed can
                  see the numbers.
                </p>
                {!claraInCall && (
                  <p className="stage__hint-agent">
                    {PRODUCT_NAME} needs a running agent worker named{" "}
                    <code>{agentName || "clara-facilitator"}</code>.
                    {summonError ? ` ${summonError}` : ""}
                  </p>
                )}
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
            {!claraInCall && dispatchTicket && (
              <button
                type="button"
                onClick={() => {
                  autoSummoned.current = true;
                  void summonClara();
                }}
                disabled={summonState === "summoning"}
              >
                {summonState === "summoning"
                  ? "Summoning…"
                  : `Summon ${PRODUCT_NAME}`}
              </button>
            )}
          </div>

          {captions.length > 0 && (
            <div className="captions" aria-live="polite">
              {captions.map((c, i) => (
                <p key={`${i}-${c.slice(0, 12)}`}>{c}</p>
              ))}
            </div>
          )}

          <div className="briefing">
            <h3>Your lines · {ROLE_META[role].title}</h3>
            <p className="fine-print">
              Speak the English lines out loud (Mazed Percept-1 is English-only
              in beta). Spanish cues are for the pitch / your friend.
            </p>
            <ol className="cue-list">
              {SPEAK_LINES[role].map((line, i) => (
                <li key={line}>
                  <strong>{line}</strong>
                  {CUE_LINES[role][i] ? <span>{CUE_LINES[role][i]}</span> : null}
                </li>
              ))}
            </ol>
          </div>
        </section>

        <aside className="side-rail">
          {showQuote ? <FactoryQuote /> : null}
          <TermsBoard deal={deal} />
        </aside>
      </div>
    </div>
  );
}

function randomCode() {
  const alphabet = "abcdefghijklmnopqrstuvwxyz0123456789";
  let out = "";
  for (let i = 0; i < 10; i += 1) {
    out += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return out;
}

export function NegotiationRoom() {
  const [tokenInfo, setTokenInfo] = useState<TokenPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [deal, setDeal] = useState<DealState>(INITIAL_DEAL);
  const [showQuote, setShowQuote] = useState(true);
  const [pitchDemo, setPitchDemo] = useState(false);
  const [role, setRole] = useState<Role>("buyer");
  const [meetingCode, setMeetingCode] = useState(randomCode);
  const [mode, setMode] = useState<"host" | "join">("host");
  const [hostKey, setHostKey] = useState("");

  const start = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const code = meetingCode.trim().toLowerCase();
      if (code.length < 8) {
        throw new Error("Meeting code must be at least 8 characters");
      }
      const params = new URLSearchParams({
        room: code,
        role,
        host: mode === "host" ? "1" : "0",
      });
      const headers: Record<string, string> = {};
      if (mode === "host" && hostKey.trim()) {
        headers["x-clara-host-key"] = hostKey.trim();
      }
      const res = await fetch(`/api/token?${params.toString()}`, {
        credentials: "include",
        headers,
      });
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
  }, [hostKey, meetingCode, mode, role]);

  if (pitchDemo) {
    return <PitchDemo onExit={() => setPitchDemo(false)} />;
  }

  if (!tokenInfo) {
    return (
      <main className="welcome">
        <div className="welcome__atmosphere" aria-hidden />
        <div className="welcome__copy">
          <p className="brand-mark brand-mark--hero">{PRODUCT_NAME}</p>
          <h1>Negotiate direct with the seller.</h1>
          <p className="lede">
            You and a friend join the same call — English buyer and Spanish
            seller. {PRODUCT_NAME} (Mazed Percept-1) is the third participant:
            hears the deal, sees the quotation, and crafts the compromise.
          </p>

          <div className="join-panel">
            <div className="role-picks" role="group" aria-label="Choose role">
              {(["buyer", "factory"] as Role[]).map((r) => (
                <button
                  key={r}
                  type="button"
                  className="role-pick"
                  data-active={role === r}
                  onClick={() => setRole(r)}
                >
                  <RoleAvatar role={r} size={56} active={role === r} />
                  <span>{ROLE_META[r].title}</span>
                  <em>{ROLE_META[r].subtitle}</em>
                </button>
              ))}
            </div>

            <div className="mode-picks">
              <button
                type="button"
                data-active={mode === "host"}
                onClick={() => setMode("host")}
              >
                Create meeting
              </button>
              <button
                type="button"
                data-active={mode === "join"}
                onClick={() => setMode("join")}
              >
                Join friend
              </button>
            </div>

            <label className="meet-code">
              Meeting code
              <input
                value={meetingCode}
                onChange={(e) => setMeetingCode(e.target.value)}
                placeholder="e.g. pitch7demo"
                spellCheck={false}
              />
            </label>
            {mode === "host" ? (
              <label className="meet-code">
                Demo host key
                <input
                  type="password"
                  value={hostKey}
                  onChange={(e) => setHostKey(e.target.value)}
                  placeholder="Required on the public demo"
                  autoComplete="off"
                  spellCheck={false}
                />
              </label>
            ) : null}
            <p className="fine-print">
              Share the same code with your friend. Host starts first (brings in
              Clara). Friend joins without the host key. Speak English cue lines —
              Percept-1 beta is English-only; Spanish lines are for the story.
            </p>
          </div>

          <div className="welcome__actions">
            <button
              type="button"
              className="btn-primary btn-primary--lg"
              onClick={start}
              disabled={loading}
            >
              {loading
                ? "Joining…"
                : mode === "host"
                  ? "Start as host"
                  : "Join meeting"}
            </button>
            <button
              type="button"
              className="btn-secondary btn-primary--lg"
              onClick={() => setPitchDemo(true)}
              data-testid="watch-pitch-demo"
            >
              Avatar pitch demo
            </button>
          </div>
          {error ? <p className="error-line">{error}</p> : null}
        </div>
        <div className="welcome__quote">
          <FactoryQuote />
          <div className="avatar-row">
            <RoleAvatar role="buyer" />
            <RoleAvatar role="klara" active />
            <RoleAvatar role="factory" />
          </div>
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
        role={(tokenInfo.role as Role) || role}
        meetingCode={tokenInfo.meetingCode || meetingCode}
        roomName={tokenInfo.room}
        agentName={tokenInfo.agentName}
        dispatchTicket={tokenInfo.dispatchTicket}
        hostKey={hostKey.trim() || undefined}
      />
    </LiveKitRoom>
  );
}
