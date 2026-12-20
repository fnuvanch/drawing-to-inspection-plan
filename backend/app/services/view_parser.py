"""Deterministic plain-English view parser used when no LLM key is configured."""

from __future__ import annotations

import re
from typing import Any, Literal, Optional

from pydantic import BaseModel


ViewStatus = Literal["all", "pending", "approved", "rejected"]
ViewGroup = Literal["none", "status", "drawing", "rule", "sheet"]
ViewSource = Literal["local", "llm"]


class ParsedView(BaseModel):
    status: ViewStatus = "all"
    ctq: bool = False
    nist: bool = False
    cal_overdue: bool = False
    low_confidence: bool = False
    sheet: Optional[int] = None
    drawing: Optional[str] = None
    rule: Optional[str] = None
    search: Optional[str] = None
    sort_flags_desc: bool = False
    group_by: ViewGroup = "none"
    source: ViewSource = "local"
    note: str = "Showing the full view"


RULE_ALIASES = {
    "low confidence": "LOW_CONFIDENCE_EXTRACTION",
    "low_confidence": "LOW_CONFIDENCE_EXTRACTION",
    "missing tolerance": "MISSING_TOLERANCE",
    "missing tol": "MISSING_TOLERANCE",
    "ten to one": "TEN_TO_ONE_RULE",
    "10:1": "TEN_TO_ONE_RULE",
    "10 to 1": "TEN_TO_ONE_RULE",
    "no gage": "NO_GAGE_AVAILABLE",
    "ctq gage": "CTQ_REQUIRES_CAPABLE_GAGE",
    "pin gage": "PIN_GAGE_FOR_HOLES",
    "thread gage": "THREAD_GAGE_TYPE",
    "sheet number": "SHEET_NUMBER_PRESENT",
    "datum": "DATUM_REFERENCE_PRESENT",
    "mmc": "MMC_MATERIAL_CONDITION",
    "reference dimension": "REFERENCE_DIMENSION",
}


def _contains_any(text: str, phrases: tuple[str, ...]) -> bool:
    return any(phrase in text for phrase in phrases)


def parse_plain_english(query: str) -> ParsedView:
    raw = query.strip()
    text = raw.lower()
    if not text or text in {"all", "show all", "reset", "clear", "full view", "everything"}:
        return ParsedView(note="Showing the full view")

    parsed = ParsedView()
    notes: list[str] = []

    if _contains_any(text, ("ctq", "critical to quality", "critical characteristic", "key characteristic")):
        parsed.ctq = True
        notes.append("CTQ")
    if _contains_any(text, ("nist", "ctc-0", "ctc 0", "ctc0")):
        parsed.nist = True
        notes.append("NIST drawings")
    if _contains_any(
        text,
        (
            "cal overdue",
            "calibration overdue",
            "overdue gage",
            "overdue gages",
            "cal due",
            "out of cal",
            "past due calibration",
        ),
    ) or ("cal" in text and "overdue" in text):
        parsed.cal_overdue = True
        notes.append("calibration-overdue gages")
    if _contains_any(
        text,
        ("low confidence", "low-confidence", "uncertain extraction", "below threshold", "confidence flag"),
    ):
        parsed.low_confidence = True
        notes.append("low-confidence extraction")

    sheet_match = re.search(r"\b(?:sheet|page)\s*(\d+)\b", text)
    if sheet_match:
        parsed.sheet = int(sheet_match.group(1))
        notes.append(f"sheet {parsed.sheet}")

    if _contains_any(text, ("approved plans", "approved", "released", "signed off", "sign-off complete")):
        parsed.status = "approved"
        notes.append("approved or released")
    elif _contains_any(text, ("rejected", "reject")):
        parsed.status = "rejected"
        notes.append("rejected")
    elif _contains_any(text, ("pending", "flag", "flags", "review", "waiting", "queue", "open flags")):
        parsed.status = "pending"
        notes.append("waiting for review")

    for alias, rule_id in RULE_ALIASES.items():
        if alias in text:
            parsed.rule = rule_id
            notes.append(rule_id)
            break
    rule_id_match = re.search(r"\b([A-Z][A-Z0-9_]{4,})\b", raw)
    if parsed.rule is None and rule_id_match:
        parsed.rule = rule_id_match.group(1)
        notes.append(parsed.rule)

    drawing_match = re.search(
        r"\b(?:drawing|part|plan)\s+([a-z0-9][a-z0-9._-]{1,32})\b",
        text,
    )
    if drawing_match:
        parsed.drawing = drawing_match.group(1)
        notes.append(f"drawing {parsed.drawing}")
    elif parsed.nist:
        parsed.drawing = "nist"

    if _contains_any(text, ("sort by flags", "most flags", "flags first", "sort flags")):
        parsed.sort_flags_desc = True
        notes.append("sorted by flags")
    elif parsed.status == "pending" and "flag" in text:
        parsed.sort_flags_desc = True

    if "group by status" in text or "grouped by status" in text:
        parsed.group_by = "status"
    elif "group by drawing" in text or "grouped by drawing" in text or "group by part" in text:
        parsed.group_by = "drawing"
    elif "group by rule" in text or "grouped by rule" in text:
        parsed.group_by = "rule"
    elif "group by sheet" in text or "grouped by sheet" in text:
        parsed.group_by = "sheet"
    if parsed.group_by != "none":
        notes.append(f"grouped by {parsed.group_by}")

    structured = any(
        [
            parsed.ctq,
            parsed.nist,
            parsed.cal_overdue,
            parsed.low_confidence,
            parsed.sheet is not None,
            parsed.drawing,
            parsed.rule,
            parsed.status != "all",
            parsed.sort_flags_desc,
            parsed.group_by != "none",
        ]
    )
    if not structured:
        parsed.search = text
        parsed.note = f"Filtered by “{raw}”. Interpreted locally with the phrase parser."
        return parsed

    parsed.note = "Interpreted locally: " + ", ".join(notes) + "."
    return parsed


def parsed_view_from_mapping(payload: dict[str, Any], source: ViewSource) -> ParsedView:
    status = payload.get("status") or "all"
    if status not in {"all", "pending", "approved", "rejected"}:
        status = "all"
    group_by = payload.get("group_by") or payload.get("groupBy") or "none"
    if group_by not in {"none", "status", "drawing", "rule", "sheet"}:
        group_by = "none"
    sheet = payload.get("sheet")
    sheet_value = int(sheet) if isinstance(sheet, int) or (isinstance(sheet, str) and sheet.isdigit()) else None
    view = ParsedView(
        status=status,  # type: ignore[arg-type]
        ctq=bool(payload.get("ctq")),
        nist=bool(payload.get("nist")),
        cal_overdue=bool(payload.get("cal_overdue") or payload.get("calOverdue")),
        low_confidence=bool(payload.get("low_confidence") or payload.get("lowConfidence")),
        sheet=sheet_value,
        drawing=(str(payload["drawing"]).strip() or None) if payload.get("drawing") else None,
        rule=(str(payload["rule"]).strip() or None) if payload.get("rule") else None,
        search=(str(payload["search"]).strip() or None) if payload.get("search") else None,
        sort_flags_desc=bool(payload.get("sort_flags_desc") or payload.get("sortFlagsDesc")),
        group_by=group_by,  # type: ignore[arg-type]
        source=source,
        note=str(payload.get("note") or ("Interpreted by LLM." if source == "llm" else "Interpreted locally.")),
    )
    return view
