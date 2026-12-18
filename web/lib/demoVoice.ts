/** Browser speech for the avatar pitch demo (no API keys required). */

export type DemoVoiceRole = "system" | "buyer" | "factory" | "klara";

type SpeakOpts = {
  role: DemoVoiceRole;
  text: string;
  /** When false, resolve immediately without speaking. */
  enabled: boolean;
};

function voices(): SpeechSynthesisVoice[] {
  if (typeof window === "undefined" || !window.speechSynthesis) return [];
  return window.speechSynthesis.getVoices();
}

/** Wait until the browser has loaded voice packs (Chrome often loads async). */
export function whenVoicesReady(timeoutMs = 1500): Promise<SpeechSynthesisVoice[]> {
  if (typeof window === "undefined" || !window.speechSynthesis) {
    return Promise.resolve([]);
  }
  const ready = voices();
  if (ready.length > 0) return Promise.resolve(ready);

  return new Promise((resolve) => {
    const done = () => {
      window.speechSynthesis.removeEventListener("voiceschanged", done);
      window.clearTimeout(timer);
      resolve(voices());
    };
    const timer = window.setTimeout(done, timeoutMs);
    window.speechSynthesis.addEventListener("voiceschanged", done);
    // Kick Chrome into loading the list.
    void window.speechSynthesis.getVoices();
  });
}

function pickVoice(
  list: SpeechSynthesisVoice[],
  langPrefix: string,
  preferFemale: boolean,
): SpeechSynthesisVoice | null {
  const matched = list.filter((v) =>
    v.lang.toLowerCase().startsWith(langPrefix.toLowerCase()),
  );
  if (matched.length === 0) return null;

  const scored = matched.map((v) => {
    const name = v.name.toLowerCase();
    let score = 0;
    if (preferFemale) {
      if (/(female|woman|samantha|victoria|karen|moira|fiona|zira|susan|sara|sofia|monica|paulina|lucia)/i.test(name)) {
        score += 3;
      }
      if (/(male|david|daniel|george|thomas|jorge|diego)/i.test(name)) score -= 2;
    } else {
      if (/(male|david|daniel|george|thomas|jorge|diego|antonio)/i.test(name)) {
        score += 3;
      }
      if (/(female|woman|samantha|victoria)/i.test(name)) score -= 2;
    }
    if (v.localService) score += 1;
    return { v, score };
  });
  scored.sort((a, b) => b.score - a.score);
  return scored[0]?.v ?? matched[0] ?? null;
}

function roleSpeech(role: DemoVoiceRole): {
  lang: string;
  rate: number;
  pitch: number;
  preferFemale: boolean;
} {
  switch (role) {
    case "klara":
      return { lang: "en-GB", rate: 1.02, pitch: 1.05, preferFemale: true };
    case "buyer":
      return { lang: "en-GB", rate: 1.05, pitch: 0.95, preferFemale: false };
    case "factory":
      return { lang: "es-ES", rate: 1.0, pitch: 1.0, preferFemale: false };
    default:
      return { lang: "en-GB", rate: 1.1, pitch: 1, preferFemale: true };
  }
}

export function cancelDemoSpeech(): void {
  if (typeof window === "undefined" || !window.speechSynthesis) return;
  window.speechSynthesis.cancel();
}

/**
 * Speak one demo line. Resolves when utterance ends (or after a short pause
 * for system / muted / unsupported browsers).
 */
export async function speakDemoLine(opts: SpeakOpts): Promise<void> {
  const text = opts.text.trim();
  if (!text) return;

  if (
    !opts.enabled ||
    opts.role === "system" ||
    typeof window === "undefined" ||
    !window.speechSynthesis
  ) {
    await sleep(opts.role === "system" ? 900 : 400);
    return;
  }

  await whenVoicesReady();
  cancelDemoSpeech();

  const cfg = roleSpeech(opts.role);
  const voice = pickVoice(voices(), cfg.lang.slice(0, 2), cfg.preferFemale);

  await new Promise<void>((resolve) => {
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = voice?.lang || cfg.lang;
    utter.rate = cfg.rate;
    utter.pitch = cfg.pitch;
    if (voice) utter.voice = voice;

    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      resolve();
    };

    utter.onend = finish;
    utter.onerror = finish;
    // Safety: never hang the demo if the engine stalls.
    const guard = window.setTimeout(finish, Math.min(28000, 1200 + text.length * 70));
    utter.onend = () => {
      window.clearTimeout(guard);
      finish();
    };
    utter.onerror = () => {
      window.clearTimeout(guard);
      finish();
    };

    window.speechSynthesis.speak(utter);
  });

  // Brief beat between speakers.
  await sleep(280);
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => window.setTimeout(r, ms));
}

export function speechSupported(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}
