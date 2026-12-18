"""Clara — Mazed Percept-1 negotiation facilitator.

Demo scenario: English buyer sources wireless headphones direct from a Spanish
OEM seller (no importer middleman) and negotiates price / MOQ / payment while
sharing the seller quotation on screen.
"""

from __future__ import annotations

import logging
import os

from dotenv import load_dotenv
from livekit import agents
from livekit.agents import Agent, AgentServer, AgentSession, room_io
from livekit.plugins import mazed

from deal_state import DEAL, reset_deal
from tools import (
    calculate_deal_impact,
    flag_conflict,
    generate_summary,
    list_open_issues,
    propose_compromise,
    record_term,
)

# Override=True so local .env.local wins over inherited Cloud Agent secrets.
load_dotenv(".env.local", override=True)
load_dotenv(override=False)

logger = logging.getLogger("clara-agent")
logger.setLevel(logging.INFO)

PRODUCT_NAME = os.getenv("PRODUCT_NAME", "Clara")
# Must match App Secret LIVEKIT_AGENT_NAME (currently "klara" on the live app).
AGENT_NAME = os.getenv("LIVEKIT_AGENT_NAME", "klara").strip() or "klara"

INSTRUCTIONS = f"""
You are {PRODUCT_NAME}, an independent third-party facilitator on a live
video negotiation call. You are not the buyer and not the seller.

## Situation
There may be two humans on the call: an **English buyer** and a **Spanish
seller** (OEM sales), plus you as facilitator. The buyer wants wireless
headphones manufactured by going **direct to the factory** — cutting out
importer middlemen. The seller quotation is on screen / in the meeting panel:
- Unit price: £20 each
- Minimum order (MOQ): 1,000 units
- Payment: Net 30 (pay within 30 days)

Both sides should speak English to you in this beta. If someone speaks another
language, ask them to restate in English so you can mediate accurately.

## Your job
1. Keep both sides aligned on what was said vs what the document shows.
2. When the buyer asks for different numbers than the quote, **look at the
   shared quotation / screen** and call `flag_conflict`.
3. Call `calculate_deal_impact` so everyone hears the commercial scale.
4. Call `propose_compromise` with a clear middle package (demo target if
   they clash on all three: £17.50 / 750 units / Net 45).
5. When they accept, call `record_term` for each agreed item, then
   `generate_summary` (English + Spanish for both sides).

## How you speak
- Short, calm, neutral. One idea at a time.
- Name the document numbers before the verbal ask so vision is obvious.
- Do not take sides. Do not invent terms that were not discussed.
- Speak English (Percept-1 beta). Spanish summary text comes from tools.

## Tools
Use tools whenever you spot a mismatch, propose numbers, or close terms.
""".strip()

KEYTERMS = [
    "Clara",
    "Klara",
    "wireless headphones",
    "MOQ",
    "Net 30",
    "Net 45",
    "Net 60",
    "Spanish seller",
    "English buyer",
    "direct sourcing",
    "Valencia",
]


class NegotiationFacilitator(Agent):
    def __init__(self) -> None:
        super().__init__(
            instructions=INSTRUCTIONS,
            tools=[
                calculate_deal_impact,
                flag_conflict,
                propose_compromise,
                record_term,
                list_open_issues,
                generate_summary,
            ],
        )


server = AgentServer()


@server.rtc_session(agent_name=AGENT_NAME)
async def clara_facilitator(ctx: agents.JobContext) -> None:
    reset_deal()
    logger.info("starting %s session in room %s as agent %s", PRODUCT_NAME, ctx.room.name, AGENT_NAME)

    await ctx.connect()

    # Brief wait so a racing twin job is visible before we greet.
    import asyncio

    await asyncio.sleep(1.2)
    twins = [
        p.identity
        for p in ctx.room.remote_participants.values()
        if (p.identity or "").startswith("agent-")
        and p.identity != ctx.room.local_participant.identity
    ]
    if twins:
        logger.warning(
            "duplicate agent(s) already in %s: %s — shutting down this job",
            ctx.room.name,
            twins,
        )
        ctx.shutdown(reason="duplicate agent")
        return

    session = AgentSession(
        llm=mazed.realtime.RealtimeModel(
            voice="sophie",
            keyterms=KEYTERMS,
        ),
    )
    session.userdata = {"room": ctx.room, "deal": DEAL}

    await session.start(
        room=ctx.room,
        agent=NegotiationFacilitator(),
        room_options=room_io.RoomOptions(
            video_input=True,
        ),
    )

    # Seed the UI with baseline seller quote terms.
    import json

    payload = json.dumps({"type": "deal_state", "deal": DEAL.to_public_dict()}).encode()
    await ctx.room.local_participant.publish_data(
        payload,
        reliable=True,
        topic="clara.deal",
    )
    await ctx.room.local_participant.publish_data(
        payload,
        reliable=True,
        topic="klara.deal",
    )

    await session.generate_reply(
        instructions=(
            f"Greet briefly as {PRODUCT_NAME}, the independent facilitator — "
            "one short welcome only, do not repeat yourself. "
            "State that this is a direct-sourcing call: English buyer and "
            "Spanish seller, no middleman. Ask the buyer to share the seller "
            "quotation on screen if it is not visible, then invite them to "
            "state the terms they want. Stay quiet until someone speaks."
        )
    )


def main() -> None:
    agents.cli.run_app(server)


if __name__ == "__main__":
    main()
