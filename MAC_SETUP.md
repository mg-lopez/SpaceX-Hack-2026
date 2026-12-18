# Run on your Mac (required for the live agent)

App Secrets power the **published web UI**. The **Python agent** still needs a local `.env.local` on the machine where you run it (this Mac).

## 1. Agent env

```bash
cd /path/to/SpaceX-Hack-2026
git pull
cd agent
cp .env.example .env.local
```

Edit `agent/.env.local` (same values you already saved in App Secrets):

```bash
MAZED_API_KEY=mzd_...          # from Mazed hackathon
LIVEKIT_URL=wss://klara-7bjvc9t7.livekit.cloud
LIVEKIT_API_KEY=...            # LiveKit → Settings → Keys
LIVEKIT_API_SECRET=...
PRODUCT_NAME=Klara
```

Also set App Secret / env `LIVEKIT_AGENT_NAME` to `klara-facilitator` (must match the agent).

No OpenAI / Claude key needed.

## 2. Start the agent

```bash
cd agent
chmod +x run-dev.sh
./run-dev.sh
```

Or:

```bash
uv venv && source .venv/bin/activate
uv pip install -r requirements.txt
python agent.py dev
```

Leave this terminal running.

## 3. Web UI (local, optional)

```bash
cd web
cp .env.example .env.local
# same LIVEKIT_* values as above
pnpm install
pnpm dev
```

Open http://localhost:3000 → **Start negotiation**.

## 4. Demo line

Ask for **£15 / 500 / 60 days** while the quote shows **£20 / 1,000 / 30 days**.
