"""Commercial reasoning tools for the negotiation facilitator."""

from __future__ import annotations

import json
import logging
from typing import Any

from livekit.agents import RunContext, function_tool, get_job_context

from deal_state import DEAL, TermLine

logger = logging.getLogger("accord-tools")


async def _broadcast(_context: RunContext) -> None:
    """Push deal state to the room so the UI Terms board updates."""
    try:
        room = get_job_context().room
    except Exception:
        logger.warning("no job context; skip deal broadcast")
        return

    payload = json.dumps({"type": "deal_state", "deal": DEAL.to_public_dict()}).encode(
        "utf-8"
    )
    await room.local_participant.publish_data(
        payload, reliable=True, topic="accord.deal"
    )


@function_tool
async def calculate_deal_impact(
    context: RunContext,
    unit_price_gbp: float,
    quantity: int,
    payment_days: int,
) -> dict[str, Any]:
    """Calculate order value and simple cash-flow impact for a proposal.

    Args:
        unit_price_gbp: Proposed unit price in pounds sterling.
        quantity: Proposed order quantity.
        payment_days: Days until payment (e.g. 30 or 60).
    """
    factory_price = 20.0
    factory_qty = 1000
    factory_days = 30

    order_value = unit_price_gbp * quantity
    factory_value = factory_price * factory_qty
    value_delta = order_value - factory_value
    extra_float_days = payment_days - factory_days

    result = {
        "order_value_gbp": round(order_value, 2),
        "factory_quote_value_gbp": round(factory_value, 2),
        "value_delta_gbp": round(value_delta, 2),
        "extra_payment_float_days": extra_float_days,
        "note": (
            f"At £{unit_price_gbp:.2f} × {quantity:,} = £{order_value:,.2f}. "
            f"Factory quote baseline £{factory_value:,.2f}. "
            f"Payment float vs Net 30: {extra_float_days:+d} days."
        ),
    }
    await _broadcast(context)
    return result


@function_tool
async def flag_conflict(
    context: RunContext,
    topic: str,
    factory_says: str,
    buyer_says: str,
    why_it_matters: str,
) -> dict[str, Any]:
    """Record a conflict between the factory quotation and the buyer's verbal ask.

    Args:
        topic: One of unit_price, moq, payment, or a short label.
        factory_says: What the on-screen / factory quote shows.
        buyer_says: What the UK buyer just asked for.
        why_it_matters: One sentence commercial impact.
    """
    key = topic if topic in DEAL.terms else topic.lower().replace(" ", "_")
    if key not in DEAL.terms:
        DEAL.terms[key] = TermLine(label=topic, factory_quote=factory_says)
    line = DEAL.terms[key]
    line.factory_quote = factory_says
    line.buyer_ask = buyer_says
    line.status = "disputed"

    issue = f"{line.label}: factory '{factory_says}' vs buyer '{buyer_says}'"
    if issue not in DEAL.open_issues:
        DEAL.open_issues.append(issue)

    await _broadcast(context)
    return {
        "status": "disputed",
        "topic": topic,
        "factory_says": factory_says,
        "buyer_says": buyer_says,
        "why_it_matters": why_it_matters,
    }


@function_tool
async def propose_compromise(
    context: RunContext,
    unit_price_gbp: float,
    quantity: int,
    payment_days: int,
    rationale: str,
) -> dict[str, Any]:
    """Propose a middle-ground package the factory and UK buyer could both accept.

    Args:
        unit_price_gbp: Compromised unit price.
        quantity: Compromised MOQ / order size.
        payment_days: Compromised payment timing in days.
        rationale: Short neutral explanation.
    """
    DEAL.terms["unit_price"].proposed = f"£{unit_price_gbp:g} each"
    DEAL.terms["unit_price"].status = "proposed"
    DEAL.terms["moq"].proposed = f"{quantity:,} units"
    DEAL.terms["moq"].status = "proposed"
    DEAL.terms["payment"].proposed = f"Net {payment_days} (pay in {payment_days} days)"
    DEAL.terms["payment"].status = "proposed"

    package = {
        "unit_price_gbp": unit_price_gbp,
        "quantity": quantity,
        "payment_days": payment_days,
        "order_value_gbp": round(unit_price_gbp * quantity, 2),
        "rationale": rationale,
    }
    await _broadcast(context)
    return package


@function_tool
async def record_term(
    context: RunContext,
    topic: str,
    agreed_value: str,
    who_conceded: str = "both",
) -> dict[str, Any]:
    """Record a confirmed commercial term after both sides accept.

    Args:
        topic: unit_price, moq, or payment.
        agreed_value: The agreed wording, e.g. '£17.50 each'.
        who_conceded: buyer, factory, or both.
    """
    key = topic if topic in DEAL.terms else topic.lower().replace(" ", "_")
    if key not in DEAL.terms:
        DEAL.terms[key] = TermLine(label=topic, factory_quote=agreed_value)
    line = DEAL.terms[key]
    line.proposed = agreed_value
    line.status = "confirmed"
    note = f"{line.label} confirmed at {agreed_value} (concession: {who_conceded})"
    DEAL.concessions.append(note)

    label_l = line.label.lower()
    DEAL.open_issues = [
        i
        for i in DEAL.open_issues
        if label_l not in i.lower() and key.replace("_", " ") not in i.lower()
    ]

    await _broadcast(context)
    return {"confirmed": True, "topic": topic, "agreed_value": agreed_value}


@function_tool
async def list_open_issues(context: RunContext) -> dict[str, Any]:
    """List outstanding commercial issues and current term statuses."""
    await _broadcast(context)
    return {
        "open_issues": list(DEAL.open_issues),
        "terms": {k: v.__dict__ for k, v in DEAL.terms.items()},
    }


@function_tool
async def generate_summary(context: RunContext) -> dict[str, Any]:
    """Generate a short bilingual (English + Simplified Chinese) meeting summary and draft terms."""
    confirmed = [
        f"{t.label}: {t.proposed or t.factory_quote}"
        for t in DEAL.terms.values()
        if t.status == "confirmed"
    ]
    proposed = [
        f"{t.label}: {t.proposed}"
        for t in DEAL.terms.values()
        if t.status == "proposed" and t.proposed
    ]
    disputed = [
        f"{t.label}: factory {t.factory_quote} vs buyer {t.buyer_ask}"
        for t in DEAL.terms.values()
        if t.status == "disputed"
    ]

    summary_en = (
        f"Direct-sourcing call: UK buyer ↔ China factory for {DEAL.product}. "
        f"Goal: manufacture without an importer middleman. "
        f"Confirmed: {'; '.join(confirmed) or 'none yet'}. "
        f"On the table: {'; '.join(proposed) or 'n/a'}. "
        f"Still open: {'; '.join(disputed + DEAL.open_issues) or 'none'}."
    )
    summary_zh = (
        f"直采谈判：英国买家 ↔ 中国工厂，产品：无线耳机。"
        f"目标：不经过进口中间商，直接谈代工条件。"
        f"已确认：{('；'.join(confirmed) if confirmed else '暂无')}。"
        f"提议中：{('；'.join(proposed) if proposed else '无')}。"
        f"未决：{('；'.join(disputed) if disputed else '无')}。"
    )
    DEAL.summary_en = summary_en
    DEAL.summary_zh = summary_zh
    await _broadcast(context)
    return {
        "summary_en": summary_en,
        "summary_zh": summary_zh,
        "draft_terms": {
            k: (v.proposed or v.factory_quote)
            for k, v in DEAL.terms.items()
            if v.status in ("confirmed", "proposed")
        },
    }
