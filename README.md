# ACCORD AI — The Intelligent Negotiation Interpreter

**ACCORD AI** is a real-time, multilingual video-call agent that facilitates international business negotiations by combining live translation, voice preservation, visual intelligence and commercial reasoning. It joins as an independent third participant: counterparties speak naturally, the agent keeps commercial terms aligned, and both sides leave with a shared understanding of what was agreed.

Live demo (Clara): https://klara.apps.grok.bot

## The problem

Language barriers, cultural friction and information asymmetry raise the cost of cross-border deals. Interpreters, long cycles and contractual misunderstandings hit hardest for SMEs that lack dedicated international negotiation teams. Even skilled negotiators must juggle numbers, documents, prior concessions and strategy—often in a second language—under cognitive load that invites expensive mistakes. Ordinary translation tools move words across languages; they do not explain what a proposal means commercially.

## How it works

ACCORD AI sits in a live video call and combines five capabilities:

- **Real-time translation** — Participants speak their preferred languages; translated speech can be delivered with consent-based voice simulation that preserves tone and identity.
- **Commercial intelligence** — The agent sizes pricing, quantities, payment structures and other deal economics as numbers move.
- **Visual verification** — With Mazed AI vision, it reads quotations, contracts and slides shared in-call and compares them to what was said.
- **Active mediation** — It flags conflicts and proposes middle paths that can satisfy both sides.
- **Agreement tracking** — It records confirmed terms, open issues and concessions, then produces bilingual summaries and draft commercial language.

The goal is lower negotiation cost, fewer misunderstandings, faster close, and global reach for companies of every size.

## What we implemented in Clara

This repository ships **Clara** (worker name `klara`): a hackathon-scale slice of ACCORD on **LiveKit** with **Mazed Percept-1** as the speaking facilitator.

- **Scenario** — English buyer ↔ Spanish OEM seller, direct sourcing of wireless headphones (no importer), with the factory quotation on screen.
- **Voice + vision** — Clara hears the buyer in English, sees the quote, and speaks as a neutral third party.
- **Spanish seller bridge** — Seller speech is transcribed (Spanish STT via LiveKit Inference), translated to English, and fed to Clara so mediation continues when the seller speaks Spanish.
- **Commercial tools** — Flag conflicts, calculate deal impact, propose compromises, record terms, list open issues, and emit bilingual (EN/ES) summaries.
- **Web app** — Meeting codes for host + friend, live Terms board, quotation panel, and a **pitch demo with browser voice** so judges can click through the arc solo.

Demo targets: seller £20 / 1,000 / Net 30 vs buyer £15 / 500 / Net 60 → compromise **£17.50 / 750 / Net 45**.

Percept-1 beta still understands **spoken English** natively; Spanish seller audio reaches Clara through the STT→translate bridge above. Full consent-based voice cloning and multi-party voice preservation remain product vision beyond this demo.

## Run locally

See `agent/`, `web/`, `DEMO.md`, `FRIEND_DEMO.md`, and `MAC_SETUP.md`. Agent needs `MAZED_API_KEY`, `LIVEKIT_*`, and `LIVEKIT_AGENT_NAME=klara`; web needs the same LiveKit values. Do not commit secrets.
