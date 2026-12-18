"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { PRODUCT_NAME, SCENARIO_BLURB } from "@/lib/brand";
import { INITIAL_DEAL, type DealState } from "@/lib/deal";
import { buildDemoBeats, type DemoBeat } from "@/lib/demoScript";
import { FactoryQuote } from "./FactoryQuote";
import { RoleAvatar } from "./RoleAvatar";
import { TermsBoard } from "./TermsBoard";

const speakerLabel: Record<DemoBeat["speaker"], string> = {
  system: "System",
  buyer: "English Buyer",
  factory: "Spanish Seller",
  klara: PRODUCT_NAME,
};

export function PitchDemo({ onExit }: { onExit: () => void }) {
  const beats = useMemo(() => buildDemoBeats(), []);
  const [elapsed, setElapsed] = useState(0);
  const [deal, setDeal] = useState<DealState>(INITIAL_DEAL);
  const [lines, setLines] = useState<DemoBeat[]>([]);
  const [phase, setPhase] = useState<"connecting" | "live" | "done">(
    "connecting",
  );
  const transcriptRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = transcriptRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [lines]);

  useEffect(() => {
    const start = performance.now();
    let raf = 0;
    let applied = 0;

    const tick = (now: number) => {
      const ms = now - start;
      setElapsed(ms);
      while (applied < beats.length && beats[applied].t <= ms) {
        const beat = beats[applied];
        setLines((prev) => [...prev, beat]);
        if (beat.deal) setDeal(beat.deal);
        if (beat.speaker !== "system") setPhase("live");
        applied += 1;
      }
      if (applied >= beats.length && ms > beats[beats.length - 1].t + 2500) {
        setPhase("done");
        return;
      }
      raf = requestAnimationFrame(tick);
    };

    const boot = window.setTimeout(() => {
      raf = requestAnimationFrame(tick);
    }, 400);

    return () => {
      window.clearTimeout(boot);
      cancelAnimationFrame(raf);
    };
  }, [beats]);

  return (
    <div className="session-grid pitch-demo" data-testid="pitch-demo">
      <header className="session-top">
        <div>
          <p className="brand-mark">{PRODUCT_NAME}</p>
          <p className="scenario-line">{SCENARIO_BLURB}</p>
        </div>
        <div className="pitch-demo__status">
          <span className="live-pill" data-live={phase !== "connecting"}>
            {phase === "connecting"
              ? "Connecting Mazed…"
              : phase === "live"
                ? "Live · Mazed Percept-1"
                : "Demo complete"}
          </span>
          <button type="button" className="btn-ghost" onClick={onExit}>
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
            <div
              style={{
                width: `${Math.min(100, (elapsed / 43000) * 100)}%`,
              }}
            />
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
