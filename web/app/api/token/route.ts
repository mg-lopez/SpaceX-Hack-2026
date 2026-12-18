import { createHash, randomBytes } from "node:crypto";

import {
  AccessToken,
  AgentDispatchClient,
  RoomServiceClient,
} from "livekit-server-sdk";
import { NextRequest, NextResponse } from "next/server";

import { getIdentity } from "../../../cursor/identity";
import {
  DEFAULT_AGENT_NAME,
  allowRate,
  attachSessionCookie,
  mintDispatchTicket,
  readOrCreateSessionId,
  sanitizeMeetingCode,
} from "../../../lib/sessionGate";

export const dynamic = "force-dynamic";

const MAX_SIGNED_IN = 20;
const MAX_ANON = 12;

async function ensureSingleAgent(
  url: string,
  apiKey: string,
  apiSecret: string,
  room: string,
  agentName: string,
): Promise<{ dispatchId: string | null; created: boolean }> {
  const rooms = new RoomServiceClient(url, apiKey, apiSecret);
  await rooms.createRoom({
    name: room,
    emptyTimeout: 60 * 15,
    maxParticipants: 8,
  });

  const client = new AgentDispatchClient(url, apiKey, apiSecret);
  let existing: Awaited<ReturnType<typeof client.listDispatch>> = [];
  try {
    existing = await client.listDispatch(room);
  } catch {
    existing = [];
  }
  const forAgent = existing.filter((d) => d.agentName === agentName);

  // Keep the oldest; delete extras that cause multi-voice glitches.
  if (forAgent.length > 0) {
    const [, ...extras] = forAgent;
    for (const d of extras) {
      try {
        await client.deleteDispatch(d.id, room);
      } catch {
        // best-effort cleanup
      }
    }
    return { dispatchId: forAgent[0].id, created: false };
  }

  const dispatch = await client.createDispatch(room, agentName, {
    metadata: JSON.stringify({ product: "Clara", role: "facilitator" }),
  });
  return { dispatchId: dispatch.id, created: true };
}

export async function GET(req: NextRequest) {
  const identity = await getIdentity(req);
  const { sessionId, setCookie } = readOrCreateSessionId(req);

  const callerKey = identity.verified
    ? `id:${identity.sub}`
    : `sid:${sessionId}`;
  const maxTokens = identity.verified ? MAX_SIGNED_IN : MAX_ANON;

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
  const agentName = process.env.LIVEKIT_AGENT_NAME || DEFAULT_AGENT_NAME;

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
        error: "Meeting code must be 6–24 letters or numbers.",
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

  // One explicit dispatch for the host — never RoomAgentDispatch (that stacked
  // multiple Claras and made her sound like a crowd).
  let dispatchId: string | null = null;
  const canDispatch = host || !meetingCode;
  if (canDispatch) {
    try {
      const ensured = await ensureSingleAgent(
        url,
        apiKey,
        apiSecret,
        room,
        agentName,
      );
      dispatchId = ensured.dispatchId;
    } catch (e) {
      const message = e instanceof Error ? e.message : "Agent dispatch failed";
      const res = NextResponse.json(
        { error: message },
        { status: 502, headers: { "cache-control": "private, no-store" } },
      );
      return attachSessionCookie(res, sessionId, setCookie);
    }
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
      dispatchId,
    },
    { headers: { "cache-control": "private, no-store" } },
  );
  return attachSessionCookie(res, sessionId, setCookie);
}
