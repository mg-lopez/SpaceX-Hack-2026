import { createHash, randomBytes } from "node:crypto";

import { RoomAgentDispatch, RoomConfiguration } from "@livekit/protocol";
import { AccessToken } from "livekit-server-sdk";
import { NextRequest, NextResponse } from "next/server";

import { getIdentity } from "../../../cursor/identity";

export const dynamic = "force-dynamic";

const MAX_SIGNED_IN = 12;
const MAX_ANON = 8;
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

function sanitizeMeetingCode(raw: string | null): string | null {
  if (!raw) return null;
  const code = raw.trim().toLowerCase().replace(/[^a-z0-9-]/g, "");
  if (code.length < 4 || code.length > 24) return null;
  return code;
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
  let maxTokens: number;

  if (identity.verified) {
    callerKey = `id:${identity.sub}`;
    maxTokens = MAX_SIGNED_IN;
  } else {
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
  const agentName = process.env.LIVEKIT_AGENT_NAME || "clara-facilitator";

  if (!url || !apiKey || !apiSecret) {
    return NextResponse.json(
      {
        error:
          "LiveKit is not configured. Set LIVEKIT_URL, LIVEKIT_API_KEY, and LIVEKIT_API_SECRET.",
      },
      { status: 503, headers: { "cache-control": "private, no-store" } },
    );
  }

  const roleParam = req.nextUrl.searchParams.get("role");
  const role =
    roleParam === "factory" || roleParam === "buyer" ? roleParam : "buyer";
  const host = req.nextUrl.searchParams.get("host") === "1";
  const meetingCode = sanitizeMeetingCode(
    req.nextUrl.searchParams.get("room"),
  );

  const room = meetingCode
    ? `clara-meet-${meetingCode}`
    : `clara-${createHash("sha256").update(callerKey).digest("hex").slice(0, 12)}-${randomBytes(3).toString("hex")}`;

  const participantId = `${role}-${createHash("sha256")
    .update(`${callerKey}:${role}:${room}`)
    .digest("hex")
    .slice(0, 10)}`;

  const displayName =
    role === "factory"
      ? "Spanish Seller"
      : identity.verified && identity.kind === "person" && identity.name
        ? identity.name.slice(0, 64)
        : "English Buyer";

  const at = new AccessToken(apiKey, apiSecret, {
    identity: participantId,
    name: displayName,
    metadata: JSON.stringify({ role }),
    ttl: "45m",
  });

  at.addGrant({
    roomJoin: true,
    room,
    canPublish: true,
    canSubscribe: true,
    canPublishData: true,
  });

  // Host (or solo room) dispatches Clara — avoids double agents when a friend joins.
  if (host || !meetingCode) {
    at.roomConfig = new RoomConfiguration({
      agents: [
        new RoomAgentDispatch({
          agentName,
        }),
      ],
    });
  }

  const token = await at.toJwt();

  return NextResponse.json(
    {
      token,
      url,
      room,
      identity: participantId,
      agentName,
      role,
      meetingCode: meetingCode || null,
    },
    { headers: { "cache-control": "private, no-store" } },
  );
}
