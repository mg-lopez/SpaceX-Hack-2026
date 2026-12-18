import { createHash, randomBytes } from "node:crypto";

import { RoomAgentDispatch, RoomConfiguration } from "@livekit/protocol";
import { AccessToken } from "livekit-server-sdk";
import { NextRequest, NextResponse } from "next/server";

import { getIdentity } from "../../../cursor/identity";

export const dynamic = "force-dynamic";

/** Caps agent dispatches per caller key per hour (cost control). */
const MAX_SIGNED_IN = 8;
const MAX_ANON = 4;
const mintLog = new Map<string, number[]>();

function allowMint(key: string, max: number): boolean {
  const now = Date.now();
  const windowMs = 60 * 60 * 1000;
  const recent = (mintLog.get(key) || []).filter((t) => now - t < windowMs);
  if (recent.length >= max) {
    mintLog.set(key, recent);
    return false;
  }
  recent.push(now);
  mintLog.set(key, recent);
  return true;
}

function roomForKey(key: string): string {
  const digest = createHash("sha256").update(key).digest("hex").slice(0, 12);
  const nonce = randomBytes(3).toString("hex");
  return `klara-${digest}-${nonce}`;
}

function participantForKey(key: string): string {
  const digest = createHash("sha256").update(key).digest("hex").slice(0, 16);
  return `buyer-${digest}`;
}

function anonKey(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const ip = forwarded || "unknown";
  const ua = req.headers.get("user-agent") || "";
  return `anon:${createHash("sha256").update(`${ip}|${ua}`).digest("hex").slice(0, 24)}`;
}

export async function GET(req: NextRequest) {
  const identity = await getIdentity(req);

  let callerKey: string;
  let displayName = "UK Buyer";
  let maxTokens: number;

  if (identity.verified) {
    callerKey = `id:${identity.sub}`;
    maxTokens = MAX_SIGNED_IN;
    if (identity.kind === "person" && identity.name) {
      displayName = identity.name.slice(0, 64);
    }
  } else {
    // Public app visitors have no Cursor identity header — still allow demos
    // with a stricter anonymous cap.
    callerKey = anonKey(req);
    maxTokens = MAX_ANON;
  }

  if (!allowMint(callerKey, maxTokens)) {
    return NextResponse.json(
      { error: "Too many negotiation sessions. Try again later." },
      { status: 429, headers: { "cache-control": "private, no-store" } },
    );
  }

  const url = process.env.LIVEKIT_URL;
  const apiKey = process.env.LIVEKIT_API_KEY;
  const apiSecret = process.env.LIVEKIT_API_SECRET;
  const agentName = process.env.LIVEKIT_AGENT_NAME || "klara-facilitator";

  if (!url || !apiKey || !apiSecret) {
    return NextResponse.json(
      {
        error:
          "LiveKit is not configured. Set LIVEKIT_URL, LIVEKIT_API_KEY, and LIVEKIT_API_SECRET.",
      },
      { status: 503, headers: { "cache-control": "private, no-store" } },
    );
  }

  const room = roomForKey(callerKey);
  const participantId = participantForKey(callerKey);

  const at = new AccessToken(apiKey, apiSecret, {
    identity: participantId,
    name: displayName,
    ttl: "30m",
  });

  at.addGrant({
    roomJoin: true,
    room,
    canPublish: true,
    canSubscribe: true,
    canPublishData: true,
  });

  at.roomConfig = new RoomConfiguration({
    agents: [
      new RoomAgentDispatch({
        agentName,
      }),
    ],
  });

  const token = await at.toJwt();

  return NextResponse.json(
    {
      token,
      url,
      room,
      identity: participantId,
      agentName,
    },
    { headers: { "cache-control": "private, no-store" } },
  );
}
