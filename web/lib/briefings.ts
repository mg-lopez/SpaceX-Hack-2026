export type Role = "buyer" | "factory";

export const ROLE_META: Record<
  Role,
  { title: string; subtitle: string; accent: string; initials: string }
> = {
  buyer: {
    title: "English Buyer",
    subtitle: "Founder · English",
    accent: "#2f4a56",
    initials: "EN",
  },
  factory: {
    title: "Spanish Seller",
    subtitle: "OEM sales · Español / English",
    accent: "#c45c26",
    initials: "ES",
  },
};

/**
 * Lines to speak out loud in ENGLISH.
 * Mazed Percept-1 beta understands spoken English only — Spanish on-screen cues
 * are for the pitch story, not for Clara's ears.
 */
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

/** On-screen Spanish cues (visual only — speak the English lines aloud). */
export const CUE_LINES: Record<Role, string[]> = {
  buyer: [
    "(Pista visual) Queremos comprar directo a fábrica, sin intermediario.",
    "La oferta es £20 / 1000 / 30 días; pedimos £15 / 500 / 60 días.",
    "Podemos aceptar el punto medio £17.50 / 750 / Net 45.",
  ],
  factory: [
    "(Pista visual — habla en inglés a Clara) Bienvenida / cotización OEM.",
    "Términos estándar: £20, MOQ 1000, Net 30. Díselo en inglés en voz alta.",
    "£15 y 500 están bajos. Responde en inglés a Clara.",
    "De acuerdo en inglés: £17.50, 750, Net 45. Podemos empezar muestras.",
  ],
};
