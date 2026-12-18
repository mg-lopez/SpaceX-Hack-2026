import { RoomAgentDispatch, RoomConfiguration } from "@livekit/protocol";
import { AccessToken } from "livekit-server-sdk";
import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const url = process.env.LIVEKIT_URL;
  const apiKey = process.env.LIVEKIT_API_KEY;
  const apiSecret = process.env.LIVEKIT_API_SECRET;
  const agentName = process.env.LIVEKIT_AGENT_NAME || "accord-facilitator";

  if (!url || !apiKey || !apiSecret) {
    return NextResponse.json(
      {
        error:
          "Missing LIVEKIT_URL, LIVEKIT_API_KEY, or LIVEKIT_API_SECRET on the server.",
      },
      { status: 500 },
    );
  }

  const room =
    req.nextUrl.searchParams.get("room") ||
    `accord-${Math.random().toString(36).slice(2, 8)}`;
  const identity =
    req.nextUrl.searchParams.get("identity") ||
    `buyer-${Math.random().toString(36).slice(2, 8)}`;

  const at = new AccessToken(apiKey, apiSecret, {
    identity,
    name: "UK Buyer",
    ttl: "2h",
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

  return NextResponse.json({
    token,
    url,
    room,
    identity,
    agentName,
  });
}
