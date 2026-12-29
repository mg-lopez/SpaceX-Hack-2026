# C.L.A.R.A — Cross-Language Agreement & Reasoning Assistant

<img width="1600" height="883" alt="image" src="https://github.com/user-attachments/assets/5611249c-ddcc-46d7-a782-27036dd818df" />
Authors: Liza Konopleva and Miguel Lopez

Hackathon demo for the **Mazed / Percept-1** track. Live app: https://klara.apps.grok.bot

Watch Pitch Demo: https://youtu.be/GIWQo1qGYfQ

**Clara** is a real-time video-call agent that joins international negotiations as an independent third participant. She combines multilingual listening, visual intelligence and commercial reasoning so counterparties catch mismatches early and leave with the same understanding of the deal.

Participants can speak in their own languages while Clara keeps the commercial thread coherent. She listens, reads documents shared on screen, checks verbal asks against written quotations, and steps in when she sees conflicts or a workable compromise. Hearing the words is not enough; Clara is built to surface what a proposal means for price, volume, payment and risk.

## Why it matters

Language barriers and information asymmetry raise the cost of cross-border deals, especially for SMEs without dedicated international teams. Negotiators must juggle numbers, paperwork and strategy—often in a second language—under load that invites expensive mistakes. Translation moves speech across languages; it rarely explains the commercial consequences of what was just offered. Clara aims to cut that friction: fewer misunderstandings, faster alignment, clearer path to confirmed terms.

## How Clara works

- **Multilingual listening** — Counterparties speak naturally; Clara bridges languages so mediation continues without forcing one tongue.
- **Commercial intelligence** — She sizes pricing, quantities, payment structures and order economics as numbers move.
- **Visual verification** — With Mazed Percept-1 vision, she reads quotations and on-screen materials and compares them to what was said.
- **Active mediation** — She flags conflicts and proposes middle paths both sides can live with.
- **Agreement tracking** — She records confirmed terms, open issues and concessions, then drafts bilingual summaries.

## What this repo implements

Clara runs on **LiveKit** with **Mazed Percept-1** (agent name `klara`):

- **Scenario** — English buyer ↔ Spanish OEM seller sourcing wireless headphones **direct from the factory** (no importer), quotation on screen.
- **Voice + vision** — Hears the English buyer, sees the quote, speaks as a neutral facilitator.
- **Live two-person translation** — Each person picks English or Spanish. Speech is translated both ways so each listener hears their own language.
- **Spanish seller bridge** — Seller speech can still be transcribed for Clara when she is asked to mediate.
- **Tools** — Flag conflict, deal impact, propose compromise, record terms, list open issues, EN/ES summary.
- **Web UI** — Host/friend meeting codes, quote panel, Terms board, and a **pitch demo with browser voice**.

| | Seller quote | Buyer ask | Compromise |
| --- | --- | --- | --- |
| Price | £20 | £15 | £17.50 |
| MOQ | 1,000 | 500 | 750 |
| Payment | Net 30 | Net 60 | Net 45 |

Percept-1 beta understands **spoken English** natively; Spanish seller audio reaches Clara via the STT bridge. Consent-based voice cloning that preserves a speaker’s own voice is future work, not in this demo.

## Setup

| Path | Role |
| --- | --- |
| `agent/` | LiveKit agent + Mazed + tools + seller bridge |
| `web/` | Next.js negotiation UI |
| `DEMO.md` / `FRIEND_DEMO.md` / `MAC_SETUP.md` | Talk tracks and Mac setup |

**Prerequisites:** Python 3.10+, Node 22+ / pnpm, LiveKit Cloud, `MAZED_API_KEY`.

```bash
# Agent
cd agent && cp .env.example .env.local   # MAZED_API_KEY + LIVEKIT_*; LIVEKIT_AGENT_NAME=klara
uv venv && source .venv/bin/activate && uv pip install -r requirements.txt
python agent.py dev   # or ./run-dev.sh

# Web
cd web && cp .env.example .env.local     # same LIVEKIT_*
pnpm install && pnpm dev                 # http://localhost:3000
```

Do not commit secrets.
