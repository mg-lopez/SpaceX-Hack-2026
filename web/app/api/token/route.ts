import { createHash } from "node:crypto";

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
  claimRoomHost,
  clientIp,
  isSameOriginPageRequest,
  mintDispatchTicket,
  readOrCreateSessionId,
  sanitizeMeetingCode,
} from "../../../lib/sessionGate";

export const dynamic = "force-dynamic";

const MAX_PER_IP = 20;
const MAX_DISPATCH_GLOBAL = 40;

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

export async function POST(req: NextRequest) {
  const identity = await getIdentity(req);
  const { sessionId, setCookie } = readOrCreateSessionId(req);

  if (!isSameOriginPageRequest(req)) {
    const res = NextResponse.json(
      { error: "Open the app in the browser to start a call." },
      { status: 403, headers: { "cache-control": "private, no-store" } },
    );
    return attachSessionCookie(res, sessionId, setCookie);
  }

  const ip = clientIp(req);
  const callerKey = identity.verified
    ? `id:${identity.sub}`
    : `ip:${ip}`;

  if (!allowRate(`mint:${callerKey}`, MAX_PER_IP)) {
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

  const body = (await req.json().catch(() => ({}))) as {
    room?: string;
    role?: string;
    lang?: string;
    host?: boolean | string | number;
  };
  const langParam = typeof body.lang === "string" ? body.lang.trim().toLowerCase() : "";
  const lang = langParam.startsWith("es") ? "es" : "en";
  const roleParam = typeof body.role === "string" ? body.role : "";
  const role =
    roleParam === "factory" || roleParam === "buyer"
      ? roleParam
      : lang === "es"
        ? "factory"
        : "buyer";
  const wantsHost = body.host === true || body.host === "1" || body.host === 1;
  const meetingCode = sanitizeMeetingCode(
    typeof body.room === "string" ? body.room : null,
  );

  if (!meetingCode) {
    const res = NextResponse.json(
      {
        error: "Meeting code must be 8–24 letters or numbers.",
      },
      { status: 400, headers: { "cache-control": "private, no-store" } },
    );
    return attachSessionCookie(res, sessionId, setCookie);
  }

  const room = `clara-meet-${meetingCode}`;
  const isHost = wantsHost && claimRoomHost(room, sessionId);

  const participantId = `${role}-${createHash("sha256")
    .update(`${callerKey}:${role}:${room}`)
    .digest("hex")
    .slice(0, 10)}`;

  const displayName =
    lang === "es"
      ? "Spanish speaker"
      : identity.verified && identity.kind === "person" && identity.name
        ? identity.name.slice(0, 64)
        : "English speaker";

  const at = new AccessToken(apiKey, apiSecret, {
    identity: participantId,
    name: displayName,
    metadata: JSON.stringify({ role, lang }),
    ttl: "45m",
  });

  at.addGrant({
    roomJoin: true,
    room,
    canPublish: true,
    canSubscribe: true,
    // Humans never send deal packets; only Clara's agent worker does.
    canPublishData: false,
  });

  // Dispatch the hosted worker for this meeting if it is not already in the
  // room. Either person can open the call; a second join reuses the same worker.
  let dispatchId: string | null = null;
  if (!allowRate("dispatch:global", MAX_DISPATCH_GLOBAL)) {
    const res = NextResponse.json(
      { error: "Clara is at capacity. Try again later." },
      { status: 429, headers: { "cache-control": "private, no-store" } },
    );
    return attachSessionCookie(res, sessionId, setCookie);
  }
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

  const token = await at.toJwt();
  const dispatchTicket = isHost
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
      lang,
      meetingCode: meetingCode || null,
      dispatchTicket,
      dispatchId,
    },
    { headers: { "cache-control": "private, no-store" } },
  );
  return attachSessionCookie(res, sessionId, setCookie);
}
