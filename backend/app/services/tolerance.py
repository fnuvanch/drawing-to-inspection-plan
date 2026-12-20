"""Tolerance-band calculations shared by matching and the rules engine."""

from typing import Optional

from app.models import ExtractedFeature
from app.services.units import convert_length, is_angular_unit, normalize_unit


TIGHT_IN = 0.0005
TIGHT_MM = 0.013
HOLE_TIGHT_IN = 0.001
HOLE_TIGHT_MM = 0.025
VALID_MATERIAL_CONDITIONS = {"MMC", "LMC", "RFS"}
ANGLE_GAGE_TYPES = {"sine_bar", "cmm", "protractor"}
LINEAR_ONLY_GAGE_TYPES = {
    "micrometer",
    "caliper",
    "pin_gage",
    "height_gage",
    "bore_gage",
    "thread_plug",
    "thread_ring",
}


def is_gdnt_feature(feature: ExtractedFeature) -> bool:
    symbol = (feature.gdnt_symbol or "").strip().lower()
    ftype = (feature.feature_type or "").strip().lower()
    return bool(symbol) or ftype.startswith("gdnt") or ftype in {
        "position",
        "profile",
        "true_position",
        "profile_of_surface",
        "profile_of_line",
    }


def is_position_or_profile(feature: ExtractedFeature) -> bool:
    blob = f"{feature.gdnt_symbol or ''} {feature.feature_type or ''}".lower()
    return any(token in blob for token in ("position", "profile", "true_position"))


def is_hole_feature(feature: ExtractedFeature) -> bool:
    blob = f"{feature.feature_type or ''} {feature.characteristic or ''}".lower()
    return any(token in blob for token in ("hole", "bore", "id ", "inner diameter", "pin hole"))


def is_thread_feature(feature: ExtractedFeature) -> bool:
    blob = f"{feature.feature_type or ''} {feature.characteristic or ''}".lower()
    return "thread" in blob or "unc" in blob or "unf" in blob or " tapped" in blob


def is_angular_feature(feature: ExtractedFeature) -> bool:
    ftype = (feature.feature_type or "").lower()
    characteristic = (feature.characteristic or "").lower()
    if is_angular_unit(feature.unit):
        return True
    return any(token in ftype or token in characteristic for token in ("angle", "angular", "chamfer angle"))


def is_reference_feature(feature: ExtractedFeature) -> bool:
    if bool(getattr(feature, "is_reference", False)):
        return True
    ttype = (feature.tolerance_type or "").lower()
    notes = (feature.notes or "").lower()
    characteristic = (feature.characteristic or "").lower()
    return ttype == "reference" or "reference" in characteristic or "(ref" in notes or " ref)" in notes


def normalize_material_condition(value: Optional[str]) -> Optional[str]:
    if not value:
        return None
    token = value.strip().upper().replace("Ⓜ", "MMC").replace("Ⓛ", "LMC").replace("Ⓢ", "RFS")
    aliases = {
        "MMC": "MMC",
        "MAXIMUM MATERIAL CONDITION": "MMC",
        "M": "MMC",
        "LMC": "LMC",
        "LEAST MATERIAL CONDITION": "LMC",
        "L": "LMC",
        "RFS": "RFS",
        "REGARDLESS OF FEATURE SIZE": "RFS",
        "S": "RFS",
    }
    return aliases.get(token, token)


def thread_is_internal(feature: ExtractedFeature) -> Optional[bool]:
    stored = getattr(feature, "thread_internal", None)
    if stored is not None:
        return bool(stored)
    blob = f"{feature.characteristic or ''} {feature.notes or ''} {feature.feature_type or ''}".lower()
    if any(token in blob for token in ("internal", "tapped", "unc-2b", "unf-2b", "-2b", "6h", "plug")):
        return True
    if any(token in blob for token in ("external", "unc-2a", "unf-2a", "-2a", "6g", "ring")):
        return False
    return None


def tolerance_band(feature: ExtractedFeature) -> Optional[float]:
    """Total tolerance band in the feature's native units."""
    if is_gdnt_feature(feature) and feature.gdnt_value is not None:
        return abs(feature.gdnt_value)
    plus = feature.tolerance_plus
    minus = feature.tolerance_minus
    if plus is None and minus is None:
        return None
    plus_v = abs(plus or 0.0)
    minus_v = abs(minus or 0.0)
    band = plus_v + minus_v
    return band if band > 0 else None


def plus_minus_magnitudes(feature: ExtractedFeature) -> tuple[Optional[float], Optional[float]]:
    plus = abs(feature.tolerance_plus) if feature.tolerance_plus is not None else None
    minus = abs(feature.tolerance_minus) if feature.tolerance_minus is not None else None
    return plus, minus


def half_band_in_unit(feature: ExtractedFeature, unit: str) -> Optional[float]:
    band = tolerance_band(feature)
    if band is None:
        return None
    converted = convert_length(band, feature.unit, unit)
    return converted / 2.0


def is_tight_tolerance(feature: ExtractedFeature) -> bool:
    if is_angular_feature(feature) or is_reference_feature(feature):
        return False
    plus, minus = plus_minus_magnitudes(feature)
    unit = normalize_unit(feature.unit)
    tight = TIGHT_IN if unit == "in" else TIGHT_MM
    if plus is not None and plus <= tight + 1e-12:
        return True
    if minus is not None and minus <= tight + 1e-12:
        return True
    if is_gdnt_feature(feature) and feature.gdnt_value is not None:
        gdnt_limit = (TIGHT_IN * 2) if unit == "in" else (TIGHT_MM * 2)
        return feature.gdnt_value <= gdnt_limit + 1e-12
    return False


def is_tight_hole(feature: ExtractedFeature) -> bool:
    if not is_hole_feature(feature) or is_thread_feature(feature):
        return False
    band = tolerance_band(feature)
    if band is None:
        return False
    unit = normalize_unit(feature.unit)
    limit = HOLE_TIGHT_IN if unit == "in" else HOLE_TIGHT_MM
    return band <= limit + 1e-12


def format_tolerance(feature: ExtractedFeature) -> str:
    if is_reference_feature(feature):
        if feature.nominal is None:
            return "(REF)"
        unit = normalize_unit(feature.unit)
        digits = 4 if unit == "in" else 3 if unit == "mm" else 2
        return f"({feature.nominal:.{digits}f} REF)"
    unit = normalize_unit(feature.unit)
    digits = 4 if unit == "in" else 2 if unit == "deg" else 3
    suffix = "°" if unit == "deg" else ""
    if feature.tolerance_plus is None and feature.tolerance_minus is None:
        if feature.gdnt_value is not None:
            return f"GD&T {feature.gdnt_value:.{digits}f}{suffix}"
        return "—"
    plus = abs(feature.tolerance_plus or 0.0)
    minus = abs(feature.tolerance_minus or 0.0)
    ttype = (feature.tolerance_type or "bilateral").lower()
    if ttype == "unilateral" or (plus == 0) != (minus == 0):
        if plus == 0:
            return (
                f"+0.0000 / -{minus:.{digits}f}{suffix}"
                if unit == "in"
                else f"+0 / -{minus:.{digits}f}{suffix}"
            )
        if minus == 0:
            return (
                f"+{plus:.{digits}f} / -0.0000{suffix}"
                if unit == "in"
                else f"+{plus:.{digits}f} / -0{suffix}"
            )
    if abs(plus - minus) < 1e-12:
        return f"±{plus:.{digits}f}{suffix}"
    return f"+{plus:.{digits}f} / -{minus:.{digits}f}{suffix}"


def format_gdnt(feature: ExtractedFeature) -> str:
    if not feature.gdnt_symbol and feature.gdnt_value is None:
        return "—"
    symbol = feature.gdnt_symbol or feature.feature_type or "GD&T"
    value = ""
    if feature.gdnt_value is not None:
        unit = normalize_unit(feature.unit)
        digits = 4 if unit == "in" else 2 if unit == "deg" else 3
        value = f" {feature.gdnt_value:.{digits}f}"
    modifier = normalize_material_condition(getattr(feature, "material_condition", None))
    modifier_txt = f" {modifier}" if modifier else ""
    datums = ""
    if feature.datums:
        datums = " | " + " ".join(feature.datums)
    return f"{symbol}{value}{modifier_txt}{datums}"
