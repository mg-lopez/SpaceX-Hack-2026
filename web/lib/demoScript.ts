import type { DealState } from "./deal";
import { INITIAL_DEAL } from "./deal";

export type DemoBeat = {
  t: number;
  speaker: "system" | "buyer" | "factory" | "klara";
  text: string;
  deal?: DealState;
};

function cloneDeal(): DealState {
  return structuredClone(INITIAL_DEAL);
}

export function buildDemoBeats(): DemoBeat[] {
  const d0 = cloneDeal();

  const d1 = cloneDeal();
  d1.terms.unit_price.buyer_ask = "£15 each";
  d1.terms.unit_price.status = "disputed";
  d1.terms.moq.buyer_ask = "500 units";
  d1.terms.moq.status = "disputed";
  d1.terms.payment.buyer_ask = "Net 60 (pay in 60 days)";
  d1.terms.payment.status = "disputed";
  d1.open_issues = [
    "Unit price: seller £20 vs buyer £15",
    "MOQ: seller 1,000 vs buyer 500",
    "Payment: seller Net 30 vs buyer Net 60",
  ];

  const d2 = cloneDeal();
  Object.assign(d2, structuredClone(d1));
  d2.terms.unit_price.proposed = "£17.50 each";
  d2.terms.unit_price.status = "proposed";
  d2.terms.moq.proposed = "750 units";
  d2.terms.moq.status = "proposed";
  d2.terms.payment.proposed = "Net 45 (pay in 45 days)";
  d2.terms.payment.status = "proposed";

  const d3 = cloneDeal();
  Object.assign(d3, structuredClone(d2));
  d3.terms.unit_price.status = "confirmed";
  d3.terms.moq.status = "confirmed";
  d3.terms.payment.status = "confirmed";
  d3.open_issues = [];
  d3.concessions = [
    "Unit price confirmed at £17.50 each (concession: both)",
    "Minimum order confirmed at 750 units (concession: both)",
    "Payment terms confirmed at Net 45 (concession: both)",
  ];
  d3.summary_en =
    "Direct-sourcing call: English buyer ↔ Spanish seller for Wireless headphones. Goal: manufacture without an importer middleman. Confirmed: Unit price: £17.50 each; Minimum order: 750 units; Payment terms: Net 45. Still open: none.";
  d3.summary_es =
    "Llamada de sourcing directo: comprador inglés ↔ vendedor español, auriculares inalámbricos. Objetivo: fabricar sin intermediario importador. Confirmado: precio £17.50; MOQ 750; pago Net 45. Pendiente: nada.";
  d3.summary_zh = d3.summary_es;

  return [
    {
      t: 0,
      speaker: "system",
      text: "Joining negotiation room… Mazed Percept-1 (Clara) connecting.",
      deal: d0,
    },
    {
      t: 1800,
      speaker: "klara",
      text: "Hi — I'm Clara, an independent facilitator. This is a direct-sourcing call: English buyer and Spanish seller, no importer. I can see the quotation on screen. What terms do you want?",
      deal: d0,
    },
    {
      t: 7000,
      speaker: "buyer",
      text: "We want to manufacture with you directly — no middleman. Your quote says £20, 1,000 units, pay in 30 days. We need £15 each, only 500 pieces, and 60 days to pay.",
      deal: d0,
    },
    {
      t: 13000,
      speaker: "factory",
      text: "Eso está por debajo de nuestra cotización de fábrica. Veinte libras y mil de mínimo es nuestra hoja OEM estándar.",
      deal: d0,
    },
    {
      t: 17500,
      speaker: "klara",
      text: "I can see the quotation: unit price £20, minimum order 1,000, pay in 30 days. You asked for £15, 500 units, and 60 days. That is a clear mismatch — let me flag it and check the commercial impact.",
      deal: d1,
    },
    {
      t: 25000,
      speaker: "klara",
      text: "At £15 × 500 = £7,500 versus the seller baseline of £20,000. Extra payment float would be +30 days. A middle path both sides could live with: £17.50 each, 750 units, Net 45 — about £13,125 order value.",
      deal: d2,
    },
    {
      t: 33000,
      speaker: "buyer",
      text: "Yes — we'll take £17.50, 750 units, Net 45.",
      deal: d2,
    },
    {
      t: 36500,
      speaker: "factory",
      text: "De acuerdo. Podemos empezar las muestras con esos términos.",
      deal: d2,
    },
    {
      t: 40000,
      speaker: "klara",
      text: "Recording confirmed terms now. I'll leave you a short English and Spanish summary so both sides leave with the same understanding.",
      deal: d3,
    },
  ];
}
