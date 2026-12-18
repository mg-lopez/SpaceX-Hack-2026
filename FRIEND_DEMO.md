# Two-person live demo (you + friend)

## Honest language note
Mazed **Percept-1 beta understands/speaks English only**. Both of you should **speak the English cue lines**. Spanish lines on screen are for the pitch story (“seller side”).

## Setup
1. Keep the agent running: `cd agent && LIVEKIT_AGENT_NAME=clara-facilitator python agent.py dev`
2. App Secrets (https://cursor.com/dashboard/apps/security/secrets):
   - `LIVEKIT_AGENT_NAME` = `clara-facilitator`
   - `ADMIN_PASSWORD` = any demo host key you choose (needed on the public app so only you can start Clara)
3. Open the live app URL after publish

## Steps
1. **You (host):** English Buyer → Create meeting → code e.g. `pitch7demo` (8+ chars) → enter **Demo host key** → Start as host
2. **Friend:** Spanish Seller → Join friend → same code → Join meeting (no host key)
3. Allow mic. Keep the quote panel visible.
4. If Clara stays on **Joining…**, click **Summon Clara**.
5. Read English lines in order → Clara mediates to **£17.50 / 750 / Net 45** → bilingual summary.

## Solo fallback
Use **Avatar pitch demo** on the landing page — full arc with avatars, no friend or agent worker required.
