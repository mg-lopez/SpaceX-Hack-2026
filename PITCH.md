# Klara — end-to-end pitch checklist

Live UI: https://klara.apps.grok.bot

## What Mazed does here

**Mazed Percept-1** is the voice+vision negotiator in the call:
- Hears you (UK buyer)
- Sees the factory quotation (panel or screen share)
- Speaks as Klara (neutral third party)
- Calls tools: flag conflict → deal math → propose compromise → record terms → EN/ZH summary

You are **not** pitching a separate translator product. Pitch: *commercial interpreter that can see the quote*.

## Before judges (2 terminals on your Mac)

### Terminal A — agent (required)

```bash
cd SpaceX-Hack-2026
git pull
cd agent
cp .env.example .env.local   # if needed
```

`agent/.env.local` must have:

```
MAZED_API_KEY=...
LIVEKIT_URL=wss://klara-7bjvc9t7.livekit.cloud
LIVEKIT_API_KEY=...
LIVEKIT_API_SECRET=...
PRODUCT_NAME=Klara
```

```bash
uv venv && source .venv/bin/activate
uv pip install -r requirements.txt
python agent.py dev
```

Leave it running. If this is off, the web UI joins a room but **Klara never speaks**.

Confirm App Secret `LIVEKIT_AGENT_NAME` = `klara-facilitator`  
(https://cursor.com/dashboard/apps/security/secrets)

### Browser — demo

1. Open https://klara.apps.grok.bot
2. Click **Start negotiation** (allow mic)
3. Keep the quote panel visible (or share `assets/demo/factory-quote.html`)
4. Say clearly:

> We want to manufacture with you directly — no importer. Your quote is £20, 1,000 units, 30 days. We need **£15**, **500** pieces, and **60 days** to pay.

5. Klara should cite the quote, flag the gap, propose **£17.50 / 750 / 45 days**
6. Say **yes** → Terms board + bilingual summary

## 30-second pitch

> SMEs want to buy direct from factories abroad, but language and paperwork create costly misunderstandings. Klara joins the video call as a third party powered by Mazed Percept-1 — it hears the negotiation, **sees** the quotation, catches when verbal terms disagree with the document, and leaves both sides with the same draft terms. Today: UK buyer, China factory, wireless headphones, no middleman.

## If something breaks

| Symptom | Fix |
| --- | --- |
| `unauthorized` | Refresh after latest publish (public join fixed) |
| Joins but no voice agent | Agent not running / wrong `LIVEKIT_AGENT_NAME` |
| Agent won't start | Check Mazed key + LiveKit URL is `wss://…` |
| Doesn't see quote | Show quote panel or screen-share the HTML quote |
