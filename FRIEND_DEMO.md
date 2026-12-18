# Two-person live demo (you + friend)

## Language (important)
Mazed **Percept-1 beta understands spoken English only**.  
Both buyer and seller must **speak the English lines out loud**. Spanish on screen is a visual cue only — not live speech translation. The EN/ES summary at the end is written text.

## Setup
1. Agent running: `cd agent && LIVEKIT_AGENT_NAME=klara PRODUCT_NAME=Clara python agent.py dev`
2. App Secret `LIVEKIT_AGENT_NAME` must be exactly `klara` (same as the worker)
3. Open the live app

## Steps
1. **You (host):** English Buyer → Create meeting → code (6+ chars) → **Start as host** — Clara joins automatically
2. **Friend:** Spanish Seller → Join friend → same code → Join meeting
3. Keep the quote visible; take turns speaking the **English** cue lines
4. If Clara is slow, tap **Summon Clara** (only if she is not already In call)

## Solo
Use **Avatar pitch demo** — full arc without a friend.
