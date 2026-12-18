"""In-memory commercial terms for the live negotiation demo."""

from __future__ import annotations

from dataclasses import asdict, dataclass, field
from typing import Any


@dataclass
class TermLine:
    label: str
    factory_quote: str
    buyer_ask: str | None = None
    proposed: str | None = None
    status: str = "open"  # open | disputed | proposed | confirmed


@dataclass
class DealState:
    """English buyer ↔ Spanish seller wireless-headphones deal."""

    product: str = "Wireless headphones"
    scenario: str = (
        "English buyer sourcing direct from a Spanish manufacturer "
        "(no importer middleman) to bring a product to market."
    )
    currency: str = "GBP"
    terms: dict[str, TermLine] = field(default_factory=dict)
    concessions: list[str] = field(default_factory=list)
    open_issues: list[str] = field(default_factory=list)
    summary_en: str | None = None
    summary_zh: str | None = None
    summary_es: str | None = None

    def __post_init__(self) -> None:
        if not self.terms:
            self.terms = {
                "unit_price": TermLine(
                    label="Unit price",
                    factory_quote="£20 each",
                ),
                "moq": TermLine(
                    label="Minimum order",
                    factory_quote="1,000 units",
                ),
                "payment": TermLine(
                    label="Payment terms",
                    factory_quote="Net 30 (pay in 30 days)",
                ),
            }
            self.open_issues = [
                "Unit price not agreed",
                "Minimum order quantity not agreed",
                "Payment timing not agreed",
            ]

    def to_public_dict(self) -> dict[str, Any]:
        return {
            "product": self.product,
            "scenario": self.scenario,
            "currency": self.currency,
            "terms": {k: asdict(v) for k, v in self.terms.items()},
            "concessions": list(self.concessions),
            "open_issues": list(self.open_issues),
            "summary_en": self.summary_en,
            "summary_zh": self.summary_zh or self.summary_es,
            "summary_es": self.summary_es,
        }


# Shared per-process state for the hackathon single-demo agent.
DEAL = DealState()


def reset_deal() -> DealState:
    global DEAL
    DEAL = DealState()
    return DEAL
