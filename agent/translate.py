"""Optional translation helpers for captions / non-English demos.

Primary demo language is English (UK buyer ↔ Percept-1).
This module supports a lightweight second-language caption path when
DEEPGRAM_API_KEY or OPENAI_API_KEY is present; otherwise it no-ops.
"""

from __future__ import annotations

import os
from typing import Optional

import httpx


async def translate_text(text: str, target_lang: str = "zh") -> Optional[str]:
    """Translate text using OpenAI-compatible chat if OPENAI_API_KEY is set."""
    api_key = os.getenv("OPENAI_API_KEY")
    if not api_key or not text.strip():
        return None

    base = os.getenv("OPENAI_BASE_URL", "https://api.openai.com/v1")
    lang_name = {"zh": "Simplified Chinese", "de": "German", "en": "English"}.get(
        target_lang, target_lang
    )
    async with httpx.AsyncClient(timeout=20.0) as client:
        resp = await client.post(
            f"{base.rstrip('/')}/chat/completions",
            headers={"Authorization": f"Bearer {api_key}"},
            json={
                "model": os.getenv("OPENAI_TRANSLATE_MODEL", "gpt-4o-mini"),
                "temperature": 0,
                "messages": [
                    {
                        "role": "system",
                        "content": (
                            f"Translate to {lang_name}. Return only the translation. "
                            "Keep currency amounts and numbers unchanged in form."
                        ),
                    },
                    {"role": "user", "content": text},
                ],
            },
        )
        resp.raise_for_status()
        data = resp.json()
        return data["choices"][0]["message"]["content"].strip()
