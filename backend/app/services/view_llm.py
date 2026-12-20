"""Optional LLM interpretation of plain-English shop-desk view requests."""

from __future__ import annotations

import json
from typing import Any

import httpx

from app.config import Settings, get_settings
from app.services.view_parser import ParsedView, parse_plain_english, parsed_view_from_mapping


SYSTEM_PROMPT = (
    "You convert a quality manager's plain-English request into a JSON view filter for a "
    "drawing-to-control-plan desk. Return ONLY JSON with keys: status (all|pending|approved|rejected), "
    "ctq (bool), nist (bool), cal_overdue (bool), low_confidence (bool), sheet (int or null), "
    "drawing (string or null), rule (rule id or null), search (string or null), "
    "sort_flags_desc (bool), group_by (none|status|drawing|rule|sheet), note (short string). "
    "Examples: 'show CTQ flags on nist' -> ctq true, nist true, status pending. "
    "'approved plans' -> status approved. 'cal overdue gages' -> cal_overdue true. "
    "'low confidence' -> low_confidence true. 'sheet 2' -> sheet 2."
)


def interpret_view(query: str, settings: Settings | None = None) -> ParsedView:
    settings = settings or get_settings()
    local = parse_plain_english(query)
    if not settings.llm_available:
        return local
    try:
        payload = _call_llm(query, settings)
        view = parsed_view_from_mapping(payload, "llm")
        if not view.note:
            view.note = "Interpreted by LLM."
        elif "LLM" not in view.note and "llm" not in view.note.lower():
            view.note = f"Interpreted by LLM. {view.note}"
        return view
    except Exception:
        local.note = f"{local.note} LLM was unavailable, so the local parser ran."
        return local


def _call_llm(query: str, settings: Settings) -> dict[str, Any]:
    body = {
        "model": settings.openai_chat_model,
        "response_format": {"type": "json_object"},
        "temperature": 0,
        "messages": [
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": query},
        ],
    }
    headers = {
        "Authorization": f"Bearer {settings.openai_api_key}",
        "Content-Type": "application/json",
    }
    with httpx.Client(timeout=30.0) as client:
        response = client.post("https://api.openai.com/v1/chat/completions", headers=headers, json=body)
        response.raise_for_status()
        payload = response.json()
    raw = payload["choices"][0]["message"]["content"]
    parsed = json.loads(raw)
    if not isinstance(parsed, dict):
        raise ValueError("LLM view response was not an object")
    return parsed
