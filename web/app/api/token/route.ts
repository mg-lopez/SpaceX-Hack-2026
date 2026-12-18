import { createHash, randomBytes } from "node:crypto";

import { RoomAgentDispatch, RoomConfiguration } from "@livekit/protocol";
import { AccessToken } from "livekit-server-sdk";
import { NextRequest, NextResponse } from "next/server";

import { getIdentity } from "../../../cursor/identity";
import {
  allowRate,
  attachSessionCookie,
  mintDispatchTicket,
  readOrCreateSessionId,
  sanitizeMeetingCode,
} from "../../../lib/sessionGate";

export const dynamic = "force-dynamic";

const MAX_SIGNED_IN = 12;
const MAX_ANON = 6;

export async function GET(req: NextRequest) {
  const identity = await getIdentity(req);
  const { sessionId, setCookie } = readOrCreateSessionId(req);

  let callerKey: string;
  let maxTokens: number;

  if (identity.verified) {
    callerKey = `id:${identity.sub}`;
    maxTokens = MAX_SIGNED_IN;
  } else {
    // Rate-limit by server-issued httpOnly cookie — not client headers.
    callerKey = `sid:${sessionId}`;
    maxTokens = MAX_ANON;
  }

  if (!allowRate(`mint:${callerKey}`, maxTokens)) {
    const res = NextResponse.json(
      { error: "Too many negotiation sessions. Try again later." },
      { status: 429, headers: { "cache-control": "private, no-store" } },
    );
    return attachSessionCookie(res, sessionId, setCookie);
  }

  const url = process.env.LIVEKIT_URL;
  const apiKey = process.env.LIVEKIT_API_KEY;
  const apiSecret = process.env.LIVEKIT_API_SECRET;
  const agentName = process.env.LIVEKIT_AGENT_NAME || "clara-facilitator";

  if (!url || !apiKey || !apiSecret) {
    const res = NextResponse.json(
      {
        error:
          "LiveKit is not configured. Set LIVEKIT_URL, LIVEKIT_API_KEY, and LIVEKIT_API_SECRET.",
      },
      { status: 503, headers: { "cache-control": "private, no-store" } },
    );
    return attachSessionCookie(res, sessionId, setCookie);
  }

  const roleParam = req.nextUrl.searchParams.get("role");
  const role =
    roleParam === "factory" || roleParam === "buyer" ? roleParam : "buyer";
  const host = req.nextUrl.searchParams.get("host") === "1";
  const meetingCode = sanitizeMeetingCode(
    req.nextUrl.searchParams.get("room"),
  );

  if (req.nextUrl.searchParams.get("room") && !meetingCode) {
    const res = NextResponse.json(
      {
        error:
          "Meeting code must be 8–24 letters or numbers (harder for strangers to guess).",
      },
      { status: 400, headers: { "cache-control": "private, no-store" } },
    );
    return attachSessionCookie(res, sessionId, setCookie);
  }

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
  const canDispatch = host || !meetingCode;
  if (canDispatch) {
    at.roomConfig = new RoomConfiguration({
      agents: [
        new RoomAgentDispatch({
          agentName,
        }),
      ],
    });
  }

  const token = await at.toJwt();
  const dispatchTicket = canDispatch
    ? mintDispatchTicket(room, sessionId)
    : null;

  const res = NextResponse.json(
    {
      token,
      url,
      room,
      identity: participantId,
      agentName,
      role,
      meetingCode: meetingCode || null,
      dispatchTicket,
    },
    { headers: { "cache-control": "private, no-store" } },
  );
  return attachSessionCookie(res, sessionId, setCookie);
}
