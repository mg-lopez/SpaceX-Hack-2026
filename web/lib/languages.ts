export type CallLang = "en" | "es";

export const LANG_META: Record<
  CallLang,
  { title: string; hear: string; speak: string }
> = {
  en: {
    title: "English",
    hear: "You hear English",
    speak: "Speak English",
  },
  es: {
    title: "Español",
    hear: "Oyes español",
    speak: "Habla en español",
  },
};

export function normalizeLang(raw: string | null | undefined): CallLang | null {
  if (!raw) return null;
  const value = raw.trim().toLowerCase();
  if (value.startsWith("es")) return "es";
  if (value.startsWith("en")) return "en";
  return null;
}

export function langFromParticipant(p: {
  identity: string;
  metadata?: string;
}): CallLang {
  try {
    if (p.metadata) {
      const meta = JSON.parse(p.metadata) as { lang?: string; role?: string };
      const fromLang = normalizeLang(meta.lang);
      if (fromLang) return fromLang;
      if (meta.role === "factory") return "es";
      if (meta.role === "buyer") return "en";
    }
  } catch {
    // ignore malformed metadata
  }
  if (p.identity.startsWith("factory-")) return "es";
  return "en";
}

export function translatedTrackLang(trackName: string | undefined): CallLang | null {
  if (!trackName) return null;
  if (trackName.endsWith("-es")) return "es";
  if (trackName.endsWith("-en")) return "en";
  return null;
}

export function roleForLang(lang: CallLang): "buyer" | "factory" {
  return lang === "es" ? "factory" : "buyer";
}
