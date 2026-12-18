# Two-person live demo (you + friend)

## Language
- **English buyer:** speak the English cue lines out loud (Percept-1 hears you).
- **Spanish seller:** speak the **Spanish** cue lines out loud. Clara receives them via LiveKit Inference STT (Spanish) → translation → reply. You do not need to switch to English mid-demo.
- The EN/ES summary at the end is still written text from Clara’s tools.

## Setup
1. Agent running: `cd agent && LIVEKIT_AGENT_NAME=klara PRODUCT_NAME=Clara python agent.py dev`
2. App Secret `LIVEKIT_AGENT_NAME` must be exactly `klara` (same as the worker)
3. Open the live app

## Steps
1. **You (host):** English Buyer → Create meeting → code (6+ chars) → **Start as host** — Clara joins automatically
2. **Friend:** Spanish Seller → Join friend → same code → Join meeting
3. Keep the quote visible; take turns — buyer English, seller Spanish
4. If Clara is slow, tap **Summon Clara** (only if she is not already In call)

## Solo
Use **Avatar pitch demo** — full arc without a friend.
