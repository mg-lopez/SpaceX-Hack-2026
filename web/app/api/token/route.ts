import { createHash, randomBytes } from "node:crypto";

import { RoomAgentDispatch, RoomConfiguration } from "@livekit/protocol";
import { AccessToken } from "livekit-server-sdk";
import { NextRequest, NextResponse } from "next/server";

import { requireIdentity } from "../../../cursor/identity";

export const dynamic = "force-dynamic";

/** Simple per-viewer mint cap to limit agent session spend. */
const MAX_TOKENS_PER_HOUR = 8;
const mintLog = new Map<string, number[]>();

function allowMint(viewerSub: string): boolean {
  const now = Date.now();
  const windowMs = 60 * 60 * 1000;
  const recent = (mintLog.get(viewerSub) || []).filter((t) => now - t < windowMs);
  if (recent.length >= MAX_TOKENS_PER_HOUR) {
    mintLog.set(viewerSub, recent);
    return false;
  }
  recent.push(now);
  mintLog.set(viewerSub, recent);
  return true;
}

function roomForViewer(viewerSub: string): string {
  const digest = createHash("sha256").update(viewerSub).digest("hex").slice(0, 12);
  const nonce = randomBytes(3).toString("hex");
  return `accord-${digest}-${nonce}`;
}

function identityForViewer(viewerSub: string): string {
  const digest = createHash("sha256").update(viewerSub).digest("hex").slice(0, 16);
  return `buyer-${digest}`;
}

export async function GET(req: NextRequest) {
  const identity = await requireIdentity(req);
  if (identity instanceof Response) {
    return identity;
  }

  if (!allowMint(identity.sub)) {
    return NextResponse.json(
      { error: "Too many negotiation sessions. Try again later." },
      { status: 429, headers: { "cache-control": "private, no-store" } },
    );
  }

  const url = process.env.LIVEKIT_URL;
  const apiKey = process.env.LIVEKIT_API_KEY;
  const apiSecret = process.env.LIVEKIT_API_SECRET;
  const agentName = process.env.LIVEKIT_AGENT_NAME || "accord-facilitator";

  if (!url || !apiKey || !apiSecret) {
    return NextResponse.json(
      {
        error:
          "LiveKit is not configured on the server yet. Local demo: set LIVEKIT_* in web/.env.local.",
      },
      { status: 503, headers: { "cache-control": "private, no-store" } },
    );
  }

  // Room and participant identity are server-chosen only (never from query params).
  const room = roomForViewer(identity.sub);
  const participantId = identityForViewer(identity.sub);
  const displayName =
    identity.kind === "person" && identity.name
      ? identity.name.slice(0, 64)
      : "UK Buyer";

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
