import { AgentDispatchClient } from "livekit-server-sdk";
import { NextRequest, NextResponse } from "next/server";

import { getIdentity } from "../../../cursor/identity";
import {
  allowRate,
  attachSessionCookie,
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

/**
 * Summon Clara into a room. Requires a short-lived dispatch ticket minted
 * only for the host (or solo) session that created the room token.
 */
export async function POST(req: NextRequest) {
  const identity = await getIdentity(req);
  const { sessionId, setCookie } = readOrCreateSessionId(req);

  const rateKey = identity.verified
    ? `dispatch:id:${identity.sub}`
    : `dispatch:sid:${sessionId}`;

  // Tight cap: summon is for recovery, not free agent minting.
  if (!allowRate(rateKey, 4, 60 * 60 * 1000)) {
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
  const agentName = process.env.LIVEKIT_AGENT_NAME || "clara-facilitator";

  if (!url || !apiKey || !apiSecret) {
    const res = NextResponse.json(
      { error: "LiveKit is not configured" },
      { status: 503, headers: { "cache-control": "private, no-store" } },
    );
    return attachSessionCookie(res, sessionId, setCookie);
  }

  try {
    const client = new AgentDispatchClient(url, apiKey, apiSecret);
    const dispatch = await client.createDispatch(room, agentName, {
      metadata: JSON.stringify({ product: "Clara", role: "facilitator" }),
    });
    const res = NextResponse.json(
      {
        ok: true,
        room,
        agentName,
        dispatchId: dispatch.id,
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
