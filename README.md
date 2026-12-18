# Klara — Direct factory negotiation agent

Hackathon demo for the **Mazed / Percept-1** track.

**Story:** A UK buyer video-calls a China manufacturer to source a product **directly** (no importer middleman). Klara joins as a neutral third party powered by **Mazed Percept-1**: it hears the negotiation, **sees** the shared factory quotation, flags conflicts, proposes compromises, and drafts bilingual terms.

## Repo layout

| Path | Role |
| --- | --- |
| `agent/` | LiveKit agent + Mazed Percept-1 + commercial tools |
| `web/` | Next.js negotiation UI (quote panel + Terms board) |
| `assets/demo/` | Full-screen factory quote for screen share |
| `DEMO.md` | 60–90s talk track |
| `MAC_SETUP.md` | Run the agent on your Mac |

## Prerequisites

- Python 3.10+
- Node 22+ / pnpm
- LiveKit Cloud project (**public** `wss://…livekit.cloud` URL)
- Mazed API key (`MAZED_API_KEY`)

## Setup

### Agent (Mac)

```bash
cd agent
cp .env.example .env.local   # fill MAZED_API_KEY + LIVEKIT_*
# LIVEKIT_AGENT_NAME=klara-facilitator
uv venv && source .venv/bin/activate
uv pip install -r requirements.txt
python agent.py dev
```

Or: `./run-dev.sh`

### Web

```bash
cd web
cp .env.example .env.local   # same LIVEKIT_* values
pnpm install
pnpm dev
```

Open http://localhost:3000 → **Start negotiation**.

## Demo numbers

| | Factory quote | Buyer ask | Compromise |
| --- | --- | --- | --- |
| Price | £20 | £15 | £17.50 |
| MOQ | 1,000 | 500 | 750 |
| Payment | 30 days | 60 days | 45 days |

See [DEMO.md](DEMO.md).

## Notes

- Percept-1 beta is **English-only** for speech. The summary tool still emits **English + Simplified Chinese** text for the factory side.
- No OpenAI / Claude key required.
- Do not commit secrets.
