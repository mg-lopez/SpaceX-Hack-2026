"use client";

import type { DealState } from "@/lib/deal";

const statusLabel: Record<string, string> = {
  open: "Open",
  disputed: "Conflict",
  proposed: "Proposed",
  confirmed: "Agreed",
};

export function TermsBoard({ deal }: { deal: DealState }) {
  const terms = Object.values(deal.terms);

  return (
    <section className="terms-board" aria-label="Agreement tracker">
      <header className="panel-head">
        <h2>Terms</h2>
        <p>Live commercial board</p>
      </header>

      <ul className="terms-list">
        {terms.map((term) => (
          <li key={term.label} data-status={term.status}>
            <div className="terms-list__top">
              <span>{term.label}</span>
              <em>{statusLabel[term.status] || term.status}</em>
            </div>
            <p>
              <strong>Factory:</strong> {term.factory_quote}
            </p>
            {term.buyer_ask ? (
              <p>
                <strong>Buyer:</strong> {term.buyer_ask}
              </p>
            ) : null}
            {term.proposed ? (
              <p>
                <strong>On table:</strong> {term.proposed}
              </p>
            ) : null}
          </li>
        ))}
      </ul>

      {(deal.summary_en || deal.summary_zh) && (
        <div className="summary-block">
          <h3>Summary</h3>
          {deal.summary_en ? <p lang="en">{deal.summary_en}</p> : null}
          {deal.summary_zh ? <p lang="zh">{deal.summary_zh}</p> : null}
        </div>
      )}
    </section>
  );
}
