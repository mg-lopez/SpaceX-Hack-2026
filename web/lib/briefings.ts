export type Role = "buyer" | "factory";

export const ROLE_META: Record<
  Role,
  { title: string; subtitle: string; accent: string; initials: string }
> = {
  buyer: {
    title: "UK Buyer",
    subtitle: "Founder · English",
    accent: "#2f4a56",
    initials: "UK",
  },
  factory: {
    title: "China Factory",
    subtitle: "OEM sales · 中文 / English",
    accent: "#c45c26",
    initials: "CN",
  },
};

/** Lines to speak out loud (English — Percept-1 hears English). */
export const SPEAK_LINES: Record<Role, string[]> = {
  buyer: [
    "We want to manufacture with you directly — no importer middleman.",
    "Your quote shows twenty pounds, one thousand units, pay in thirty days.",
    "We need fifteen pounds each, only five hundred pieces, and sixty days to pay.",
    "Yes — we'll take seventeen fifty, seven hundred fifty units, net forty-five.",
  ],
  factory: [
    "Welcome. This is our factory quotation for wireless headphones OEM.",
    "Our standard sheet is twenty pounds, minimum one thousand, net thirty.",
    "Fifteen pounds and five hundred is below our quotation.",
    "Agreed — seventeen fifty, seven hundred fifty units, net forty-five. We can start samples.",
  ],
};

/** On-screen cue in the other language (for the pitch / friend reading). */
export const CUE_LINES: Record<Role, string[]> = {
  buyer: [
    "（买家意图）我们想直采工厂，不要进口中间商。",
    "报价是 £20 / 1000 / 30天；我们要 £15 / 500 / 60天。",
    "可以接受中间方案 £17.50 / 750 / Net 45。",
  ],
  factory: [
    "欢迎。这是无线耳机代工报价单。",
    "标准条款：£20、起订 1000、Net 30。",
    "£15 和 500 件低于报价。",
    "同意 £17.50、750 件、Net 45，可以开样品。",
  ],
};
