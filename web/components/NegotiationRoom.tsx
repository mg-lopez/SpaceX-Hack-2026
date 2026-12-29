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
import { useCallback, useEffect, useMemo, useState } from "react";

import { PRODUCT_NAME, SCENARIO_BLURB } from "@/lib/brand";
import {
  CUE_LINES,
  ROLE_META,
  SPEAK_LINES,
  type Role,
} from "@/lib/briefings";
import { INITIAL_DEAL, type DealState } from "@/lib/deal";
import {
  LANG_META,
  langFromParticipant,
  roleForLang,
  type CallLang,
} from "@/lib/languages";
import { FactoryQuote } from "./FactoryQuote";
import { PitchDemo } from "./PitchDemo";
import { RoleAvatar } from "./RoleAvatar";
import { TermsBoard } from "./TermsBoard";
import { TranslationAudio } from "./TranslationAudio";

type TokenPayload = {
  token: string;
  url: string;
  room: string;
  identity: string;
  role?: Role;
  lang?: CallLang;
  meetingCode?: string | null;
  agentName?: string;
  dispatchTicket?: string | null;
};

function isClaraSender(from?: {
  identity?: string;
  isAgent?: boolean;
  kind?: ParticipantKind | number;
} | null): boolean {
  if (!from) return false;
  if (from.isAgent) return true;
  if (from.kind === ParticipantKind.AGENT) return true;
  if (typeof from.kind === "number" && from.kind === 4) return true;
  if (!from.identity) return false;
  return /^(agent-|klara-|clara-)/i.test(from.identity);
}

function applyDealPacket(
  msg: {
    payload: Uint8Array;
    from?: {
      identity?: string;
      isAgent?: boolean;
      kind?: ParticipantKind | number;
    };
  },
  onDeal: (deal: DealState) => void,
) {
  if (!isClaraSender(msg.from)) return;
  try {
    const text = new TextDecoder().decode(msg.payload);
    const data = JSON.parse(text) as { type?: string; deal?: DealState };
    if (data.type === "deal_state" && data.deal) {
      onDeal(data.deal);
    }
  } catch {
    // ignore malformed packets
  }
}

function DealSync({ onDeal }: { onDeal: (deal: DealState) => void }) {
  useDataChannel("clara.deal", (msg) => applyDealPacket(msg, onDeal));
  useDataChannel("klara.deal", (msg) => applyDealPacket(msg, onDeal));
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
  lang,
  meetingCode,
  roomName,
  dispatchTicket,
}: {
  deal: DealState;
  setDeal: (d: DealState) => void;
  showQuote: boolean;
  setShowQuote: (v: boolean) => void;
  role: Role;
  lang: CallLang;
  meetingCode?: string | null;
  roomName: string;
  dispatchTicket?: string | null;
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
  const [copied, setCopied] = useState(false);
  const inviteUrl =
    typeof window !== "undefined" && meetingCode
      ? `${window.location.origin}/?join=${encodeURIComponent(meetingCode)}`
      : "";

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
      lang: langFromParticipant(p),
      isLocal: p.isLocal,
    }));
    if (!list.some((p) => p.isLocal)) {
      list.unshift({
        id: localParticipant.identity,
        name: localParticipant.name || ROLE_META[role].title,
        role,
        lang,
        isLocal: true,
      });
    }
    return list;
  }, [participants, localParticipant, role, lang]);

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
      const res = await fetch("/api/dispatch", {
        method: "POST",
        headers: { "content-type": "application/json" },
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
  }, [dispatchTicket, roomName]);

  // No auto-summon — host token already creates exactly one agent dispatch.
  // Extra summons stacked voices and made Clara sound like a crowd.

  return (
    <div className="session-grid">
      <DealSync onDeal={setDeal} />
      <TranslationAudio lang={lang} />
      <RoomAudioRenderer />

      <header className="session-top">
        <div>
          <p className="brand-mark">{PRODUCT_NAME}</p>
          <p className="scenario-line">
            {SCENARIO_BLURB}
            {meetingCode ? ` · code ${meetingCode}` : ""}
            {` · you speak ${LANG_META[lang].title}`}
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
                          ? `${person.isLocal ? "You" : "Connected"} · ${
                              LANG_META[person.lang || lang].title
                            }`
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
                  {lang === "es"
                    ? "Habla en español. Oirás a la otra persona en español."
                    : "Speak English. You will hear the other person in English."}{" "}
                  Say “Clara” if you want the facilitator to step in.
                </p>
                {!claraInCall && summonError ? (
                  <p className="stage__hint-agent">{summonError}</p>
                ) : null}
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

          {inviteUrl ? (
            <div className="invite-box">
              <div>
                <strong>Invite your friend</strong>
                <p>
                  Send this link. They choose Spanish or English, join the same
                  call, and you each hear the other in your own language.
                </p>
                <code>{inviteUrl}</code>
              </div>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard.writeText(inviteUrl).then(() => {
                    setCopied(true);
                    window.setTimeout(() => setCopied(false), 2000);
                  });
                }}
              >
                {copied ? "Copied" : "Copy invite link"}
              </button>
            </div>
          ) : null}

          <div className="briefing">
            <h3>Your lines · {ROLE_META[role].title}</h3>
            <p className="fine-print">
              Speak these lines in <strong>{LANG_META[lang].title}</strong>. The
              other person hears them translated into their language. Keep the
              quotation visible. Headphones help on a recorded demo.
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
  const [lang, setLang] = useState<CallLang>("en");
  const [meetingCode, setMeetingCode] = useState(randomCode);
  const [mode, setMode] = useState<"host" | "join">("host");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const join = (params.get("join") || "").trim().toLowerCase();
    if (join.length >= 8) {
      setMode("join");
      setMeetingCode(join);
      setLang("es");
      setRole("factory");
    }
  }, []);

  const chooseLang = useCallback((next: CallLang) => {
    setLang(next);
    setRole(roleForLang(next));
  }, []);

  const start = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const code = meetingCode.trim().toLowerCase();
      if (code.length < 8) {
        throw new Error("Meeting code must be at least 8 characters");
      }
      const res = await fetch("/api/token", {
        method: "POST",
        headers: { "content-type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          room: code,
          role: roleForLang(lang),
          lang,
          host: mode === "host",
        }),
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
  }, [lang, meetingCode, mode]);

  if (pitchDemo) {
    return <PitchDemo onExit={() => setPitchDemo(false)} />;
  }

  if (!tokenInfo) {
    return (
      <main className="welcome">
        <div className="welcome__atmosphere" aria-hidden />
        <div className="welcome__copy">
          <p className="brand-mark brand-mark--hero">{PRODUCT_NAME}</p>
          <h1>Talk in your language. Hear theirs.</h1>
          <p className="lede">
            Start a call, send the invite link, and join from two devices. One
            person speaks Spanish, the other speaks English, and each hears the
            other live in their own language. {PRODUCT_NAME} can still join as
            the facilitator.
          </p>

          <div className="join-panel">
            <p className="pick-label">I speak</p>
            <div className="role-picks" role="group" aria-label="Choose language">
              {(["en", "es"] as CallLang[]).map((code) => (
                <button
                  key={code}
                  type="button"
                  className="role-pick"
                  data-active={lang === code}
                  onClick={() => chooseLang(code)}
                >
                  <RoleAvatar
                    role={roleForLang(code)}
                    size={56}
                    active={lang === code}
                  />
                  <span>{LANG_META[code].title}</span>
                  <em>
                    {LANG_META[code].speak} · {LANG_META[code].hear}
                  </em>
                </button>
              ))}
            </div>

            <div className="mode-picks">
              <button
                type="button"
                data-active={mode === "host"}
                onClick={() => setMode("host")}
              >
                New call
              </button>
              <button
                type="button"
                data-active={mode === "join"}
                onClick={() => setMode("join")}
              >
                Join with a code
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
            <p className="fine-print">
              After you start, copy the invite link and send it to your friend.
              They open it on their own device, pick their language, and join
              the same call. Allow the microphone when the browser asks.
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
                  ? "Start a call"
                  : "Join the call"}
            </button>
            <button
              type="button"
              className="btn-secondary btn-primary--lg"
              onClick={() => setPitchDemo(true)}
              data-testid="watch-pitch-demo"
            >
              Watch pitch demo with voice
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
        lang={tokenInfo.lang === "es" ? "es" : lang}
        meetingCode={tokenInfo.meetingCode || meetingCode}
        roomName={tokenInfo.room}
        dispatchTicket={tokenInfo.dispatchTicket}
      />
    </LiveKitRoom>
  );
}
