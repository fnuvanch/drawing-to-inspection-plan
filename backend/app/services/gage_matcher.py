"""Match extracted drawing features to shop gage inventory."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date
from typing import Optional

from app.models import ExtractedFeature, Gage
from app.schemas import GageCandidate, GageMatchResult
from app.services.tolerance import (
    ANGLE_GAGE_TYPES,
    is_angular_feature,
    is_hole_feature,
    is_position_or_profile,
    is_reference_feature,
    is_thread_feature,
    is_tight_hole,
    is_tight_tolerance,
    thread_is_internal,
    tolerance_band,
)
from app.services.units import convert_length, is_angular_unit, normalize_unit


TEN_TO_ONE = 0.10


@dataclass
class _ScoredGage:
    gage: Gage
    score: float
    covers_range: bool
    passes_ten_to_one: bool
    rationale: str


def _gage_value(value: float, gage: Gage, feature_unit: str) -> float:
    if is_angular_unit(feature_unit) or is_angular_unit(gage.units):
        return value
    return convert_length(value, feature_unit, gage.units)


def _covers_range(feature: ExtractedFeature, gage: Gage) -> bool:
    if is_angular_feature(feature):
        if gage.gage_type == "cmm":
            return True
        if gage.gage_type not in ANGLE_GAGE_TYPES:
            return False
        if feature.nominal is None:
            return True
        if is_angular_unit(gage.units) or gage.gage_type == "cmm":
            return gage.range_min - 1e-9 <= feature.nominal <= gage.range_max + 1e-9
        return False
    if feature.nominal is None:
        # GD&T-only characteristics are evaluated on a CMM regardless of a linear range.
        return gage.gage_type == "cmm"
    if is_angular_unit(gage.units):
        return False
    nominal = _gage_value(feature.nominal, gage, feature.unit)
    return gage.range_min - 1e-9 <= nominal <= gage.range_max + 1e-9


def _passes_ten_to_one(feature: ExtractedFeature, gage: Gage) -> bool:
    if is_reference_feature(feature):
        return True
    band = tolerance_band(feature)
    if band is None or band <= 0:
        return False
    if is_angular_feature(feature):
        if gage.gage_type == "cmm":
            return True
        if not is_angular_unit(gage.units) and gage.gage_type not in {"sine_bar", "protractor"}:
            return False
        limit = band * TEN_TO_ONE
        return gage.resolution <= limit + 1e-12 and gage.uncertainty <= limit + 1e-12
    if is_angular_unit(gage.units):
        return False
    band_in_gage_units = convert_length(band, feature.unit, gage.units)
    limit = band_in_gage_units * TEN_TO_ONE
    return gage.resolution <= limit + 1e-12 and gage.uncertainty <= limit + 1e-12


def _preferred_types(feature: ExtractedFeature) -> list[str]:
    if is_reference_feature(feature):
        return ["caliper", "cmm", "height_gage", "micrometer"]
    if is_angular_feature(feature):
        method = (getattr(feature, "angle_method", None) or "").lower()
        if method == "sine_bar":
            return ["sine_bar", "cmm", "protractor"]
        if method == "protractor":
            return ["protractor", "cmm", "sine_bar"]
        if method == "cmm":
            return ["cmm", "sine_bar", "protractor"]
        return ["cmm", "sine_bar", "protractor"]
    if is_thread_feature(feature):
        internal = thread_is_internal(feature)
        if internal is True:
            return ["thread_plug", "cmm"]
        if internal is False:
            return ["thread_ring", "cmm"]
        return ["thread_plug", "thread_ring", "cmm"]
    if is_position_or_profile(feature):
        return ["cmm", "micrometer", "bore_gage", "height_gage"]
    if is_tight_hole(feature):
        return ["pin_gage", "cmm", "bore_gage"]
    if is_tight_tolerance(feature):
        return ["cmm", "micrometer", "bore_gage", "height_gage"]
    if is_hole_feature(feature):
        return ["pin_gage", "bore_gage", "cmm", "caliper"]
    ftype = (feature.feature_type or "").lower()
    if "height" in ftype or "step" in ftype:
        return ["height_gage", "cmm", "caliper"]
    # Medium linear dimensions: micrometer if the band is reasonably tight, else caliper.
    band = tolerance_band(feature)
    unit = normalize_unit(feature.unit)
    medium_limit = 0.005 if unit == "in" else 0.13
    if band is not None and band <= medium_limit:
        return ["micrometer", "height_gage", "caliper", "cmm"]
    return ["caliper", "micrometer", "height_gage", "cmm"]


def _type_score(gage_type: str, preferred: list[str]) -> float:
    if gage_type in preferred:
        rank = preferred.index(gage_type)
        return 40.0 - rank * 6.0
    return 4.0


def _status_score(gage: Gage) -> tuple[float, str]:
    if gage.status == "available":
        due_note = ""
        if gage.calibration_due and gage.calibration_due < date.today():
            return 2.0, "calibration date is past due"
        return 12.0, due_note
    if gage.status == "cal_overdue":
        return 1.0, "gage is marked calibration overdue"
    return 0.0, f"gage status is {gage.status}"


def _score_gage(feature: ExtractedFeature, gage: Gage, preferred: list[str]) -> _ScoredGage:
    covers = _covers_range(feature, gage)
    ten = _passes_ten_to_one(feature, gage)
    reasons: list[str] = []
    score = 0.0

    score += _type_score(gage.gage_type, preferred)
    reasons.append(f"type {gage.gage_type} preference rank")

    if covers:
        score += 25.0
        reasons.append("covers nominal size")
    else:
        score -= 40.0
        reasons.append("does not cover nominal size")

    if ten:
        score += 25.0
        reasons.append("passes 10:1 resolution/uncertainty rule")
    else:
        score -= 10.0
        reasons.append("fails 10:1 resolution/uncertainty rule")

    status_pts, status_note = _status_score(gage)
    score += status_pts
    if status_note:
        reasons.append(status_note)

    # Prefer a gage whose resolution is comfortably inside the 10:1 window without being extreme overkill.
    band = tolerance_band(feature)
    if band and ten and not is_reference_feature(feature):
        if is_angular_feature(feature):
            band_g = band
        else:
            band_g = convert_length(band, feature.unit, gage.units)
        ratio = gage.resolution / band_g if band_g else 1.0
        score += max(0.0, 8.0 - abs(ratio - 0.05) * 40.0)

    feature_u = normalize_unit(feature.unit)
    gage_u = normalize_unit(gage.units)
    if is_angular_feature(feature):
        if gage.gage_type == "cmm" or feature_u == gage_u:
            score += 6.0
            reasons.append("angle method units are compatible")
        else:
            score -= 8.0
            reasons.append(f"angle feature in {feature_u} vs gage units {gage_u}")
    elif feature_u != gage_u:
        score -= 8.0
        reasons.append(f"converted {feature.unit} feature to {gage.units} gage units")
    else:
        score += 6.0
        reasons.append("gage units match the feature")

    return _ScoredGage(
        gage=gage,
        score=score,
        covers_range=covers,
        passes_ten_to_one=ten,
        rationale="; ".join(reasons),
    )


def match_feature(feature: ExtractedFeature, gages: list[Gage]) -> GageMatchResult:
    preferred = _preferred_types(feature)
    scored = [_score_gage(feature, gage, preferred) for gage in gages]
    scored.sort(key=lambda item: item.score, reverse=True)

    candidates = [
        GageCandidate(
            gage_id=item.gage.id,
            asset_id=item.gage.gage_id,
            name=item.gage.name,
            gage_type=item.gage.gage_type,
            score=round(item.score, 2),
            covers_range=item.covers_range,
            passes_ten_to_one=item.passes_ten_to_one,
            rationale=item.rationale,
        )
        for item in scored[:8]
    ]

    viable = [item for item in scored if item.covers_range]
    capable = [item for item in viable if item.passes_ten_to_one and item.gage.status == "available"]
    selected_row: Optional[_ScoredGage] = None
    if capable:
        selected_row = capable[0]
    elif viable:
        selected_row = viable[0]
    elif scored:
        selected_row = scored[0]

    if selected_row is None:
        return GageMatchResult(
            selected=None,
            candidates=[],
            rationale="No gages in inventory.",
            ten_to_one_ok=False,
            range_ok=False,
        )

    selected = GageCandidate(
        gage_id=selected_row.gage.id,
        asset_id=selected_row.gage.gage_id,
        name=selected_row.gage.name,
        gage_type=selected_row.gage.gage_type,
        score=round(selected_row.score, 2),
        covers_range=selected_row.covers_range,
        passes_ten_to_one=selected_row.passes_ten_to_one,
        rationale=selected_row.rationale,
    )

    pref_txt = ", ".join(preferred)
    rationale = (
        f"Preferred types for this characteristic: {pref_txt}. "
        f"Selected {selected_row.gage.gage_id} ({selected_row.gage.name}). "
        f"{selected_row.rationale}."
    )
    if not selected_row.covers_range:
        rationale += " No inventory gage fully covers the nominal size."
    if not selected_row.passes_ten_to_one:
        rationale += " Selected gage does not satisfy the 10:1 rule."

    return GageMatchResult(
        selected=selected,
        candidates=candidates,
        rationale=rationale,
        ten_to_one_ok=selected_row.passes_ten_to_one,
        range_ok=selected_row.covers_range,
    )
