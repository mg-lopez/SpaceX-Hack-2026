# Demo talk track (60–90 seconds)

**Working product name:** Accord (rename before submission)

## Why this call exists

A UK founder wants wireless headphones manufactured. Instead of buying through an importer, they video-call the **China factory directly** to negotiate price, minimum order, and payment — so they can bring the product to market without a middleman.

## Setup

1. Start the agent: `cd agent && source .venv/bin/activate && python agent.py dev`
2. Start the web UI: `cd web && pnpm dev`
3. Open the app → **Start negotiation**
4. Keep the **quote panel** visible (or screen-share `assets/demo/factory-quote.html`)

## Script

**You (UK buyer):**
> We want to manufacture with you directly — no importer. Your quote says £20, 1,000 units, pay in 30 days. We need **£15 each**, only **500** pieces, and **60 days** to pay.

**Accord (agent) should:**
1. Look at / cite the quotation: £20 / 1,000 / 30 days
2. Restate your ask: £15 / 500 / 60 days
3. Flag the commercial gap (tools + spoken)
4. Propose a middle package: **£17.50 / 750 / 45 days**
5. When you accept, record terms and produce EN + ZH summary

**You:**
> Yes — we'll take £17.50, 750 units, Net 45.

## Pitch one-liner

> Translation alone is not enough. Accord is the third person on a direct-factory call who can **see the quote**, catch mismatches, and leave both sides with the same terms.
