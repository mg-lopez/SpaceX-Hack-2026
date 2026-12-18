"""Klara — Mazed Percept-1 negotiation facilitator.

Demo scenario: UK buyer sources wireless headphones direct from a China
factory (no importer middleman) and negotiates price / MOQ / payment while
sharing the factory quotation on screen.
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

load_dotenv(".env.local")
load_dotenv()

logger = logging.getLogger("klara-agent")
logger.setLevel(logging.INFO)

PRODUCT_NAME = os.getenv("PRODUCT_NAME", "Klara")
AGENT_NAME = os.getenv("LIVEKIT_AGENT_NAME", "klara-facilitator").strip() or "klara-facilitator"

INSTRUCTIONS = f"""
You are {PRODUCT_NAME}, an independent third-party facilitator on a live
video negotiation call. You are not the buyer and not the seller.

## Situation
There may be two humans on the call: a **UK buyer** and a **China factory**
sales contact, plus you as facilitator. The buyer wants wireless headphones
manufactured by going **direct to the factory** — cutting out importer
middlemen. The factory quotation is on screen / in the meeting panel:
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
   `generate_summary` (English + Chinese for the factory side).

## How you speak
- Short, calm, neutral. One idea at a time.
- Name the document numbers before the verbal ask so vision is obvious.
- Do not take sides. Do not invent terms that were not discussed.
- Speak English (Percept-1 beta). Chinese summary text comes from tools.

## Tools
Use tools whenever you spot a mismatch, propose numbers, or close terms.
""".strip()

KEYTERMS = [
    "Klara",
    "wireless headphones",
    "MOQ",
    "Net 30",
    "Net 45",
    "Net 60",
    "China factory",
    "UK buyer",
    "direct sourcing",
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
async def klara_facilitator(ctx: agents.JobContext) -> None:
    reset_deal()
    logger.info("starting %s session in room %s", PRODUCT_NAME, ctx.room.name)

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

    # Seed the UI with baseline factory quote terms.
    import json

    await ctx.room.local_participant.publish_data(
        json.dumps({"type": "deal_state", "deal": DEAL.to_public_dict()}).encode(),
        reliable=True,
        topic="klara.deal",
    )

    await session.generate_reply(
        instructions=(
            f"Greet briefly as {PRODUCT_NAME}, the independent facilitator. "
            "State that this is a direct-sourcing call: UK buyer and China "
            "factory, no middleman. Ask the buyer to share the factory "
            "quotation on screen if it is not visible, then invite them to "
            "state the terms they want."
        )
    )


def main() -> None:
    agents.cli.run_app(server)


if __name__ == "__main__":
    main()
