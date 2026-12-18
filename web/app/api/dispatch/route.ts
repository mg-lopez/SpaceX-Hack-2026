import { AgentDispatchClient } from "livekit-server-sdk";
import { NextRequest, NextResponse } from "next/server";

import { getIdentity } from "../../../cursor/identity";
import {
  DEFAULT_AGENT_NAME,
  allowRate,
  attachSessionCookie,
  clientIp,
  isSameOriginPageRequest,
  readOrCreateSessionId,
  verifyDispatchTicket,
} from "../../../lib/sessionGate";

export const dynamic = "force-dynamic";

function sanitizeRoom(raw: string | null): string | null {
  if (!raw) return null;
  const room = raw.trim().toLowerCase().replace(/[^a-z0-9-]/g, "");
  if (room.length < 8 || room.length > 64) return null;
  if (!room.startsWith("clara-") && !room.startsWith("klara-")) return null;
  return room;
}

/** Summon Clara only if none is already dispatched for this room. */
export async function POST(req: NextRequest) {
  const identity = await getIdentity(req);
  const { sessionId, setCookie } = readOrCreateSessionId(req);

  if (!isSameOriginPageRequest(req)) {
    const res = NextResponse.json(
      { error: "Open the app in the browser to summon Clara." },
      { status: 403, headers: { "cache-control": "private, no-store" } },
    );
    return attachSessionCookie(res, sessionId, setCookie);
  }

  const ip = clientIp(req);
  const callerKey = identity.verified ? `id:${identity.sub}` : `ip:${ip}`;
  if (
    !allowRate(`dispatch:${callerKey}`, 3) ||
    !allowRate("dispatch:global", 40)
  ) {
    const res = NextResponse.json(
      { error: "Too many summon attempts. Try again later." },
      { status: 429, headers: { "cache-control": "private, no-store" } },
    );
    return attachSessionCookie(res, sessionId, setCookie);
  }

  const body = (await req.json().catch(() => ({}))) as {
    room?: string;
    ticket?: string;
  };
  const room = sanitizeRoom(body.room || null);
  const ticket = typeof body.ticket === "string" ? body.ticket : "";

  if (!room || !ticket) {
    const res = NextResponse.json(
      { error: "Room and host dispatch ticket required" },
      { status: 400, headers: { "cache-control": "private, no-store" } },
    );
    return attachSessionCookie(res, sessionId, setCookie);
  }

  if (!verifyDispatchTicket(ticket, room, sessionId)) {
    const res = NextResponse.json(
      { error: "Invalid or expired summon ticket" },
      { status: 403, headers: { "cache-control": "private, no-store" } },
    );
    return attachSessionCookie(res, sessionId, setCookie);
  }

  const url = process.env.LIVEKIT_URL;
  const apiKey = process.env.LIVEKIT_API_KEY;
  const apiSecret = process.env.LIVEKIT_API_SECRET;
  const agentName = process.env.LIVEKIT_AGENT_NAME || DEFAULT_AGENT_NAME;

  if (!url || !apiKey || !apiSecret) {
    const res = NextResponse.json(
      { error: "LiveKit is not configured" },
      { status: 503, headers: { "cache-control": "private, no-store" } },
    );
    return attachSessionCookie(res, sessionId, setCookie);
  }

  try {
    const client = new AgentDispatchClient(url, apiKey, apiSecret);
    const existing = await client.listDispatch(room);
    const forAgent = existing.filter((d) => d.agentName === agentName);

    if (forAgent.length > 0) {
      const [keep, ...extras] = forAgent;
      for (const d of extras) {
        try {
          await client.deleteDispatch(d.id, room);
        } catch {
          // best-effort
        }
      }
      const res = NextResponse.json(
        {
          ok: true,
          room,
          agentName,
          dispatchId: keep.id,
          alreadyPresent: true,
        },
        { headers: { "cache-control": "private, no-store" } },
      );
      return attachSessionCookie(res, sessionId, setCookie);
    }

    const dispatch = await client.createDispatch(room, agentName, {
      metadata: JSON.stringify({ product: "Clara", role: "facilitator" }),
    });
    const res = NextResponse.json(
      {
        ok: true,
        room,
        agentName,
        dispatchId: dispatch.id,
        alreadyPresent: false,
      },
      { headers: { "cache-control": "private, no-store" } },
    );
    return attachSessionCookie(res, sessionId, setCookie);
  } catch (e) {
    const message = e instanceof Error ? e.message : "Dispatch failed";
    const res = NextResponse.json(
      { error: message },
      { status: 502, headers: { "cache-control": "private, no-store" } },
    );
    return attachSessionCookie(res, sessionId, setCookie);
  }
}
