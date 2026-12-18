import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

import { NextRequest, NextResponse } from "next/server";

const COOKIE = "clara_sid";
const TICKET_TTL_MS = 45 * 60 * 1000;

/** LiveKit agent worker name — must match App Secret LIVEKIT_AGENT_NAME. */
export const DEFAULT_AGENT_NAME = "klara";

function signingKey(): string {
  const key = process.env.LIVEKIT_API_SECRET;
  if (!key) {
    throw new Error("LIVEKIT_API_SECRET is required to sign dispatch tickets");
  }
  return key;
}

export function readOrCreateSessionId(req: NextRequest): {
  sessionId: string;
  setCookie: boolean;
} {
  const existing = req.cookies.get(COOKIE)?.value;
  if (existing && /^[a-zA-Z0-9_-]{16,64}$/.test(existing)) {
    return { sessionId: existing, setCookie: false };
  }
  return {
    sessionId: randomBytes(24).toString("base64url"),
    setCookie: true,
  };
}

export function attachSessionCookie(
  res: NextResponse,
  sessionId: string,
  setCookie: boolean,
): NextResponse {
  if (setCookie) {
    res.cookies.set(COOKIE, sessionId, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
  }
  return res;
}

/** Short-lived capability to summon Clara into one room (host session). */
export function mintDispatchTicket(room: string, sessionId: string): string {
  const exp = Date.now() + TICKET_TTL_MS;
  const payload = `${room}.${exp}.${sessionId}`;
  const sig = createHmac("sha256", signingKey())
    .update(payload)
    .digest("base64url");
  return `${payload}.${sig}`;
}

export function verifyDispatchTicket(
  ticket: string,
  room: string,
  sessionId: string,
): boolean {
  const parts = ticket.split(".");
  if (parts.length !== 4) return false;
  const [ticketRoom, expRaw, ticketSession, sig] = parts;
  if (ticketRoom !== room) return false;
  if (ticketSession !== sessionId) return false;
  const exp = Number(expRaw);
  if (!Number.isFinite(exp) || exp < Date.now()) return false;

  const payload = `${ticketRoom}.${expRaw}.${ticketSession}`;
  const expected = createHmac("sha256", signingKey())
    .update(payload)
    .digest("base64url");
  try {
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    return a.length === b.length && timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

const windows = new Map<string, number[]>();

export function allowRate(
  key: string,
  max: number,
  windowMs = 60 * 60 * 1000,
): boolean {
  const now = Date.now();
  const recent = (windows.get(key) || []).filter((t) => now - t < windowMs);
  if (recent.length >= max) {
    windows.set(key, recent);
    return false;
  }
  recent.push(now);
  windows.set(key, recent);

  if (windows.size > 5000) {
    for (const [k, times] of windows) {
      const keep = times.filter((t) => now - t < windowMs);
      if (keep.length === 0) windows.delete(k);
      else windows.set(k, keep);
    }
  }
  return true;
}

export function sanitizeMeetingCode(raw: string | null): string | null {
  if (!raw) return null;
  const code = raw.trim().toLowerCase().replace(/[^a-z0-9-]/g, "");
  if (code.length < 6 || code.length > 24) return null;
  return code;
}
