import { createHash, randomBytes } from "node:crypto";

import { RoomAgentDispatch, RoomConfiguration } from "@livekit/protocol";
import { AccessToken } from "livekit-server-sdk";
import { NextRequest, NextResponse } from "next/server";

import { getIdentity } from "../../../cursor/identity";
import {
  allowRate,
  attachSessionCookie,
  canStartAgent,
  mintDispatchTicket,
  readOrCreateSessionId,
  sanitizeMeetingCode,
} from "../../../lib/sessionGate";

export const dynamic = "force-dynamic";

const MAX_AGENT_PER_PRINCIPAL = 10;
const MAX_JOIN_ANON = 8;
const MAX_AGENT_GLOBAL = 40;

export async function GET(req: NextRequest) {
  const identity = await getIdentity(req);
  const { sessionId, setCookie } = readOrCreateSessionId(req);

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
  const wantsHost = req.nextUrl.searchParams.get("host") === "1";
  const meetingCode = sanitizeMeetingCode(
    req.nextUrl.searchParams.get("room"),
  );
  const hostKey = req.headers.get("x-clara-host-key");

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

  // Only a verified viewer or the demo host key may start Clara.
  const wantsAgent = wantsHost || !meetingCode;
  let principal: string | null = null;
  let canDispatch = false;

  if (wantsAgent) {
    const gate = canStartAgent(identity, hostKey);
    if (!gate.ok) {
      const res = NextResponse.json(
        {
          error:
            "To start Clara, sign in to Grok Build or enter the demo host key.",
        },
        { status: 401, headers: { "cache-control": "private, no-store" } },
      );
      return attachSessionCookie(res, sessionId, setCookie);
    }
    principal = gate.principal;
    if (!allowRate(`agent:${principal}`, MAX_AGENT_PER_PRINCIPAL)) {
      const res = NextResponse.json(
        { error: "Too many Clara sessions for this host. Try again later." },
        { status: 429, headers: { "cache-control": "private, no-store" } },
      );
      return attachSessionCookie(res, sessionId, setCookie);
    }
    if (!allowRate("agent:global", MAX_AGENT_GLOBAL)) {
      const res = NextResponse.json(
        { error: "Demo capacity reached. Try again later." },
        { status: 429, headers: { "cache-control": "private, no-store" } },
      );
      return attachSessionCookie(res, sessionId, setCookie);
    }
    canDispatch = true;
  } else {
    // Join-only: no agent. Cap anonymous joins by verified id when present.
    const joinKey = identity.verified
      ? `join:id:${identity.sub}`
      : `join:sid:${sessionId}`;
    if (!allowRate(joinKey, MAX_JOIN_ANON)) {
      const res = NextResponse.json(
        { error: "Too many joins. Try again later." },
        { status: 429, headers: { "cache-control": "private, no-store" } },
      );
      return attachSessionCookie(res, sessionId, setCookie);
    }
  }

  const callerKey =
    principal ||
    (identity.verified ? `id:${identity.sub}` : `sid:${sessionId}`);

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

  if (canDispatch && principal) {
    at.roomConfig = new RoomConfiguration({
      agents: [
        new RoomAgentDispatch({
          agentName,
        }),
      ],
    });
  }

  const token = await at.toJwt();
  const dispatchTicket =
    canDispatch && principal ? mintDispatchTicket(room, principal) : null;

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
      principal: canDispatch ? principal : null,
    },
    { headers: { "cache-control": "private, no-store" } },
  );
  return attachSessionCookie(res, sessionId, setCookie);
}
