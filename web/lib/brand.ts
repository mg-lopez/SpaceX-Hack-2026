export const PRODUCT_NAME = process.env.NEXT_PUBLIC_PRODUCT_NAME || "Clara";

export const SCENARIO_BLURB =
  "English buyer · Spanish seller · direct sourcing — no importer middleman";

/** Must match the LiveKit agent worker registration name / App Secret. */
export const DEFAULT_AGENT_NAME =
  process.env.NEXT_PUBLIC_LIVEKIT_AGENT_NAME || "klara";
