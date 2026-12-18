import { AgentDispatchClient } from "livekit-server-sdk";
import { NextRequest, NextResponse } from "next/server";

import { getIdentity } from "../../../cursor/identity";

export const dynamic = "force-dynamic";

function sanitizeRoom(raw: string | null): string | null {
  if (!raw) return null;
  const room = raw.trim().toLowerCase().replace(/[^a-z0-9-]/g, "");
  if (room.length < 8 || room.length > 64) return null;
  if (!room.startsWith("clara-") && !room.startsWith("klara-")) return null;
  return room;
}

/**
 * Explicitly summon the Clara agent into an existing LiveKit room.
 * Used when room-config dispatch did not attach (name mismatch / missed host).
 */
export async function POST(req: NextRequest) {
  await getIdentity(req);

  const body = (await req.json().catch(() => ({}))) as {
    room?: string;
  };
  const room = sanitizeRoom(body.room || null);
  if (!room) {
    return NextResponse.json(
      { error: "Valid room name required" },
      { status: 400, headers: { "cache-control": "private, no-store" } },
    );
  }

  const url = process.env.LIVEKIT_URL;
  const apiKey = process.env.LIVEKIT_API_KEY;
  const apiSecret = process.env.LIVEKIT_API_SECRET;
  const agentName = process.env.LIVEKIT_AGENT_NAME || "clara-facilitator";

  if (!url || !apiKey || !apiSecret) {
    return NextResponse.json(
      { error: "LiveKit is not configured" },
      { status: 503, headers: { "cache-control": "private, no-store" } },
    );
  }

  try {
    const client = new AgentDispatchClient(url, apiKey, apiSecret);
    const dispatch = await client.createDispatch(room, agentName, {
      metadata: JSON.stringify({ product: "Clara", role: "facilitator" }),
    });
    return NextResponse.json(
      {
        ok: true,
        room,
        agentName,
        dispatchId: dispatch.id,
      },
      { headers: { "cache-control": "private, no-store" } },
    );
  } catch (e) {
    const message = e instanceof Error ? e.message : "Dispatch failed";
    return NextResponse.json(
      { error: message, room, agentName },
      { status: 502, headers: { "cache-control": "private, no-store" } },
    );
  }
}
