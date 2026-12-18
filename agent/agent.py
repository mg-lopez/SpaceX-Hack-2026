"""Clara — Mazed Percept-1 negotiation facilitator.

Demo scenario: English buyer sources wireless headphones direct from a Spanish
OEM seller (no importer middleman) and negotiates price / MOQ / payment while
sharing the seller quotation on screen.
"""

from __future__ import annotations

import asyncio
import json
import logging
import os

from dotenv import load_dotenv
from livekit import agents, rtc
from livekit.agents import Agent, AgentServer, AgentSession, room_io
from livekit.plugins import mazed

from deal_state import DEAL, reset_deal
from seller_bridge import SellerSpeechBridge, is_seller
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
video negotiation call with TWO humans: an English buyer and a Spanish seller
(OEM). You are not the buyer and not the seller.

## Situation
The buyer wants wireless headphones manufactured by going **direct to the
factory** — no importer middleman. The seller quotation is on screen:
- Unit price: £20 each
- Minimum order (MOQ): 1,000 units
- Payment: Net 30 (pay within 30 days)

## Critical listening rules
- Both humans may speak. Treat whoever is speaking as the current speaker.
- Address the **buyer** vs **seller** by role when you can tell them apart
  (buyer usually asks for lower price / lower MOQ / longer payment; seller
  defends the quotation).
- You hear the **buyer** as live English audio. The **Spanish seller** may
  speak Spanish; their speech arrives as auto-translated English text tagged
  `[Spanish seller speaking — auto-translated to English]`. Treat that text
  as what the seller just said — do not ask them to switch to English.
- Never ignore the second person. If only one side has spoken, invite the other.

## Your job
1. Keep both sides aligned on what was said vs what the document shows.
2. When verbal numbers disagree with the quote, **look at the quotation /
   screen** and call `flag_conflict`.
3. Call `calculate_deal_impact` so everyone hears the commercial scale.
4. Call `propose_compromise` with a clear middle package (demo target if they
   clash on all three: £17.50 / 750 units / Net 45).
5. When they accept, call `record_term` for each agreed item, then
   `generate_summary` (English + Spanish text for both sides).

## How you speak
- Short, calm, neutral. One idea at a time. Speak English.
- Name the document numbers before the verbal ask so vision is obvious.
- Do not take sides. Do not invent terms that were not discussed.
- After your greeting, wait for humans — do not fill silence with repeats.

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
    "seventeen fifty",
    "seven hundred fifty",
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


def _is_human(participant: rtc.Participant) -> bool:
    ident = (participant.identity or "").lower()
    if ident.startswith("agent-"):
        return False
    kind = getattr(participant, "kind", None)
    kind_name = str(kind).lower() if kind is not None else ""
    if "agent" in kind_name:
        return False
    return True


def _wire_active_speaker_switching(
    room: rtc.Room, session: AgentSession
) -> None:
    """LiveKit agents link to ONE participant; switch among English speakers.

    Spanish sellers (`factory-*`) are handled by SellerSpeechBridge STT — do
    not route their mic into Percept-1 (English-only audio).
    """

    def on_active_speakers(speakers: list[rtc.Participant]) -> None:
        try:
            room_io_obj = session.room_io
        except Exception:
            return

        for speaker in speakers:
            if not _is_human(speaker):
                continue
            # Seller Spanish audio goes through the STT bridge, not Mazed.
            if is_seller(speaker):
                continue
            linked = room_io_obj.linked_participant
            if linked is not None and linked.identity == speaker.identity:
                return
            try:
                room_io_obj.set_participant(speaker.identity)
                logger.info(
                    "listening to active speaker %s (%s)",
                    speaker.identity,
                    speaker.name or "",
                )
            except Exception:
                logger.exception("failed to switch listen link to %s", speaker.identity)
            return

    room.on("active_speakers_changed", on_active_speakers)


@server.rtc_session(agent_name=AGENT_NAME)
async def clara_facilitator(ctx: agents.JobContext) -> None:
    reset_deal()
    logger.info(
        "starting %s session in room %s as agent %s",
        PRODUCT_NAME,
        ctx.room.name,
        AGENT_NAME,
    )

    await ctx.connect()

    # Brief wait so a racing twin job is visible before we greet.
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
            # Keep the session alive when the first linked speaker disconnects
            # so we can keep listening to the other human.
            close_on_disconnect=False,
        ),
    )

    _wire_active_speaker_switching(ctx.room, session)

    # Prefer linking Mazed audio to the English buyer when present.
    humans = [p for p in ctx.room.remote_participants.values() if _is_human(p)]
    logger.info(
        "humans in room at start: %s",
        [(p.identity, p.name) for p in humans],
    )
    for human in humans:
        if not is_seller(human):
            try:
                session.room_io.set_participant(human.identity)
                logger.info("initial listen link → %s", human.identity)
            except Exception:
                logger.exception("failed initial listen link to %s", human.identity)
            break

    seller_bridge = SellerSpeechBridge(ctx.room, session)
    seller_bridge.start()

    async def _on_shutdown(_: str = "") -> None:
        await seller_bridge.aclose()

    ctx.add_shutdown_callback(_on_shutdown)

    payload = json.dumps(
        {"type": "deal_state", "deal": DEAL.to_public_dict()}
    ).encode()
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
            "Say you are facilitating for both the English buyer and the Spanish "
            "seller. The buyer can speak English; the seller may speak Spanish "
            "and you will receive an automatic translation. "
            "Ask them to keep the quotation visible, then invite either side to "
            "state the terms they want. Stay quiet until someone speaks."
        )
    )


def main() -> None:
    agents.cli.run_app(server)


if __name__ == "__main__":
    main()
