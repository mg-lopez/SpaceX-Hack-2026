# Two-person live demo (you + friend)

## Honest language note
Mazed **Percept-1 beta understands/speaks English only**. Both of you should **speak the English cue lines**. Spanish lines on screen are for the pitch story (“seller side”).

## Setup
1. Keep the agent running (this VM or your Mac): `cd agent && python agent.py dev`
2. Confirm App Secret `LIVEKIT_AGENT_NAME` = `clara-facilitator` (must match the worker)
3. Open https://clara.apps.grok.bot (after rename/publish) — or local `http://localhost:3000`

## Steps
1. **You (host):** choose **English Buyer** → **Create meeting** → code e.g. `pitch7demo` (8+ chars) → **Start as host**
2. **Friend:** same site → **Spanish Seller** → **Join friend** → same code → **Join meeting**
3. Allow mic. Keep the quote panel visible (or screen-share it).
4. If Clara stays on **Joining…**, click **Summon Clara** (or wait ~5s for auto-summon).
5. Read your English lines in order (shown in the briefing panel).
6. Clara should flag the mismatch and propose **£17.50 / 750 / Net 45**.
7. Both say yes → terms board + bilingual (EN/ES) summary.

## Numbers to hit
| | Quote | Buyer ask | Compromise |
| --- | --- | --- | --- |
| Price | £20 | £15 | £17.50 |
| MOQ | 1,000 | 500 | 750 |
| Pay | 30 days | 60 days | 45 days |
