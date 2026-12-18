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
    subtitle: "OEM sales · Español",
    accent: "#c45c26",
    initials: "ES",
  },
};

/**
 * Lines to speak out loud.
 * Buyer: English (heard by Percept-1).
 * Seller: Spanish — Clara hears via STT + translation bridge.
 */
export const SPEAK_LINES: Record<Role, string[]> = {
  buyer: [
    "We want to manufacture with you directly — no importer middleman.",
    "Your quote shows twenty pounds, one thousand units, pay in thirty days.",
    "We need fifteen pounds each, only five hundred pieces, and sixty days to pay.",
    "Yes — we'll take seventeen fifty, seven hundred fifty units, net forty-five.",
  ],
  factory: [
    "Bienvenidos. Esta es nuestra cotización de fábrica para auriculares inalámbricos OEM.",
    "Nuestra hoja estándar es veinte libras, mínimo mil unidades, pago a treinta días.",
    "Quince libras y quinientas unidades están por debajo de nuestra cotización.",
    "De acuerdo — diecisiete cincuenta, setecientas cincuenta unidades, neto cuarenta y cinco. Podemos empezar las muestras.",
  ],
};

/** Secondary gloss / cue under each speak line. */
export const CUE_LINES: Record<Role, string[]> = {
  buyer: [
    "(Pista visual) Queremos comprar directo a fábrica, sin intermediario.",
    "La oferta es £20 / 1000 / 30 días; pedimos £15 / 500 / 60 días.",
    "Podemos aceptar el punto medio £17.50 / 750 / Net 45.",
  ],
  factory: [
    "(EN) Welcome — this is our OEM factory quotation for wireless headphones.",
    "(EN) Standard sheet: £20, MOQ 1,000, Net 30.",
    "(EN) £15 and 500 units are below our quotation.",
    "(EN) Agreed — £17.50, 750 units, Net 45. We can start samples.",
  ],
};
