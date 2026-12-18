"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { PRODUCT_NAME, SCENARIO_BLURB } from "@/lib/brand";
import { INITIAL_DEAL, type DealState } from "@/lib/deal";
import { buildDemoBeats, type DemoBeat } from "@/lib/demoScript";
import {
  cancelDemoSpeech,
  speakDemoLine,
  speechSupported,
  whenVoicesReady,
} from "@/lib/demoVoice";
import { FactoryQuote } from "./FactoryQuote";
import { RoleAvatar } from "./RoleAvatar";
import { TermsBoard } from "./TermsBoard";

const speakerLabel: Record<DemoBeat["speaker"], string> = {
  system: "System",
  buyer: "English Buyer",
  factory: "Spanish Seller",
  klara: PRODUCT_NAME,
};

type Phase = "idle" | "connecting" | "live" | "done";

export function PitchDemo({ onExit }: { onExit: () => void }) {
  const beats = useMemo(() => buildDemoBeats(), []);
  const [deal, setDeal] = useState<DealState>(INITIAL_DEAL);
  const [lines, setLines] = useState<DemoBeat[]>([]);
  const [phase, setPhase] = useState<Phase>("idle");
  const [index, setIndex] = useState(0);
  const [voiceOn, setVoiceOn] = useState(true);
  const [voiceReady, setVoiceReady] = useState(false);
  const [runId, setRunId] = useState(0);
  const transcriptRef = useRef<HTMLDivElement>(null);
  const voiceOnRef = useRef(voiceOn);
  const cancelledRef = useRef(false);

  voiceOnRef.current = voiceOn;

  useEffect(() => {
    cancelledRef.current = false;
    void whenVoicesReady().then((list) => {
      if (!cancelledRef.current) setVoiceReady(list.length > 0 || speechSupported());
    });
    return () => {
      cancelledRef.current = true;
      cancelDemoSpeech();
    };
  }, []);

  useEffect(() => {
    const el = transcriptRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [lines]);

  const resetAndPlay = useCallback(() => {
    cancelDemoSpeech();
    setDeal(INITIAL_DEAL);
    setLines([]);
    setIndex(0);
    setPhase("connecting");
    setRunId((n) => n + 1);
  }, []);

  // Auto-start once on mount (user already clicked "Watch pitch demo").
  useEffect(() => {
    resetAndPlay();
  }, [resetAndPlay]);

  useEffect(() => {
    // runId === 0 → not started yet; ignore until resetAndPlay.
    if (runId === 0) return;
    if (index >= beats.length) {
      setPhase("done");
      return;
    }

    let alive = true;
    const beat = beats[index];

    const run = async () => {
      setLines((prev) => [...prev, beat]);
      if (beat.deal) setDeal(beat.deal);
      if (beat.speaker !== "system") setPhase("live");

      await speakDemoLine({
        role: beat.speaker,
        text: beat.text,
        enabled: voiceOnRef.current,
      });

      if (!alive || cancelledRef.current) return;
      setIndex((i) => i + 1);
    };

    void run();
    return () => {
      alive = false;
      cancelDemoSpeech();
    };
  }, [beats, index, runId]);

  const progress =
    beats.length === 0 ? 0 : Math.min(100, (index / beats.length) * 100);

  const exit = () => {
    cancelledRef.current = true;
    cancelDemoSpeech();
    onExit();
  };

  const toggleVoice = () => {
    const next = !voiceOn;
    setVoiceOn(next);
    if (!next) cancelDemoSpeech();
  };

  return (
    <div className="session-grid pitch-demo" data-testid="pitch-demo">
      <header className="session-top">
        <div>
          <p className="brand-mark">{PRODUCT_NAME}</p>
          <p className="scenario-line">{SCENARIO_BLURB}</p>
        </div>
        <div className="pitch-demo__status">
          <span className="live-pill" data-live={phase === "live"}>
            {phase === "connecting"
              ? "Connecting Mazed…"
              : phase === "live"
                ? voiceOn
                  ? "Live with voice · Mazed Percept-1"
                  : "Live · muted"
                : phase === "done"
                  ? "Demo complete"
                  : "Ready"}
          </span>
          <button
            type="button"
            className="btn-ghost"
            onClick={toggleVoice}
            aria-pressed={voiceOn}
            data-testid="pitch-voice-toggle"
            title={
              voiceReady
                ? voiceOn
                  ? "Mute demo voice"
                  : "Unmute demo voice"
                : "Voice uses your browser’s speech engine"
            }
          >
            {voiceOn ? "Mute voice" : "Unmute voice"}
          </button>
          {phase === "done" ? (
            <button
              type="button"
              className="btn-ghost"
              onClick={resetAndPlay}
              data-testid="pitch-replay"
            >
              Replay
            </button>
          ) : null}
          <button type="button" className="btn-ghost" onClick={exit}>
            Exit demo
          </button>
        </div>
      </header>

      <div className="session-main">
        <section className="stage">
          <div className="stage__video pitch-demo__stage">
            <div className="pitch-demo__participants avatar-row">
              <RoleAvatar
                role="buyer"
                speaking={
                  lines.length > 0 &&
                  lines[lines.length - 1]?.speaker === "buyer"
                }
              />
              <RoleAvatar
                role="klara"
                speaking={
                  phase !== "connecting" &&
                  lines.length > 0 &&
                  lines[lines.length - 1]?.speaker === "klara"
                }
                label={PRODUCT_NAME}
                subtitle="Mazed Percept-1 · sees quote"
              />
              <RoleAvatar
                role="factory"
                speaking={
                  lines.length > 0 &&
                  lines[lines.length - 1]?.speaker === "factory"
                }
              />
            </div>

            <div
              className="pitch-demo__transcript"
              aria-live="polite"
              ref={transcriptRef}
            >
              {lines.length === 0 ? (
                <p className="pitch-demo__waiting">
                  Mazed joining the room as a third participant…
                  {voiceOn ? " Turn up your volume — lines play with voice." : null}
                </p>
              ) : (
                lines.map((line, i) => (
                  <p key={`${line.t}-${i}`} data-speaker={line.speaker}>
                    <strong>{speakerLabel[line.speaker]}</strong>
                    {line.text}
                  </p>
                ))
              )}
            </div>
          </div>

          <div className="pitch-demo__progress" aria-hidden>
            <div style={{ width: `${progress}%` }} />
          </div>
        </section>

        <aside className="side-rail">
          <FactoryQuote />
          <TermsBoard deal={deal} />
        </aside>
      </div>
    </div>
  );
}
