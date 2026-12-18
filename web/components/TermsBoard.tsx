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
  const spanish = deal.summary_es || deal.summary_zh;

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
              <strong>Seller:</strong> {term.factory_quote}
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

      {(deal.summary_en || spanish) && (
        <div className="summary-block">
          <h3>Summary</h3>
          {deal.summary_en ? <p lang="en">{deal.summary_en}</p> : null}
          {spanish ? <p lang="es">{spanish}</p> : null}
        </div>
      )}
    </section>
  );
}
