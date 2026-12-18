export type TermLine = {
  label: string;
  factory_quote: string;
  buyer_ask: string | null;
  proposed: string | null;
  status: "open" | "disputed" | "proposed" | "confirmed" | string;
};

export type DealState = {
  product: string;
  scenario: string;
  currency: string;
  terms: Record<string, TermLine>;
  concessions: string[];
  open_issues: string[];
  summary_en: string | null;
  summary_zh: string | null;
  summary_es?: string | null;
};

export const INITIAL_DEAL: DealState = {
  product: "Wireless headphones",
  scenario:
    "English buyer sourcing direct from a Spanish manufacturer (no importer middleman) to bring a product to market.",
  currency: "GBP",
  terms: {
    unit_price: {
      label: "Unit price",
      factory_quote: "£20 each",
      buyer_ask: null,
      proposed: null,
      status: "open",
    },
    moq: {
      label: "Minimum order",
      factory_quote: "1,000 units",
      buyer_ask: null,
      proposed: null,
      status: "open",
    },
    payment: {
      label: "Payment terms",
      factory_quote: "Net 30 (pay in 30 days)",
      buyer_ask: null,
      proposed: null,
      status: "open",
    },
  },
  concessions: [],
  open_issues: [
    "Unit price not agreed",
    "Minimum order quantity not agreed",
    "Payment timing not agreed",
  ],
  summary_en: null,
  summary_zh: null,
  summary_es: null,
};
