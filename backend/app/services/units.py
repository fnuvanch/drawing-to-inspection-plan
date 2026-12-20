"""Unit conversion helpers used by matching, rules, and export."""

from typing import Optional


INCH_ALIASES = {"in", "inch", "inches", '"'}
MM_ALIASES = {"mm", "millimeter", "millimeters", "millimetre", "millimetres"}
DEG_ALIASES = {"deg", "degree", "degrees", "°", "deg.", "angular"}


def normalize_unit(unit: Optional[str]) -> str:
    if not unit:
        return "in"
    value = unit.strip().lower()
    if value in INCH_ALIASES:
        return "in"
    if value in MM_ALIASES:
        return "mm"
    if value in DEG_ALIASES:
        return "deg"
    return value


def is_angular_unit(unit: Optional[str]) -> bool:
    return normalize_unit(unit) == "deg"


def is_linear_unit(unit: Optional[str]) -> bool:
    return normalize_unit(unit) in {"in", "mm"}


def convert_length(value: float, from_unit: str, to_unit: str) -> float:
    src = normalize_unit(from_unit)
    dst = normalize_unit(to_unit)
    if src == dst:
        return value
    if src == "deg" or dst == "deg":
        return value
    if src == "in" and dst == "mm":
        return value * 25.4
    if src == "mm" and dst == "in":
        return value / 25.4
    return value


def units_compatible(a: Optional[str], b: Optional[str]) -> bool:
    return normalize_unit(a) == normalize_unit(b)


def format_length(value: Optional[float], unit: str, digits: int = 4) -> str:
    if value is None:
        return "—"
    unit_n = normalize_unit(unit)
    if unit_n == "in":
        return f"{value:.{digits}f} in"
    if unit_n == "deg":
        return f"{value:.2f} deg"
    return f"{value:.3f} mm"
