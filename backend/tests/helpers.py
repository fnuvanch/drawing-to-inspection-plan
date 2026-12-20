from datetime import date, timedelta

from app.models import ExtractedFeature, Gage
from app.schemas import GageCandidate, GageMatchResult


def make_feature(**overrides) -> ExtractedFeature:
    data = dict(
        id=1,
        drawing_id=1,
        feature_key="F1",
        characteristic="Overall length",
        feature_type="linear",
        nominal=1.0,
        unit="in",
        tolerance_plus=0.005,
        tolerance_minus=-0.005,
        tolerance_type="bilateral",
        gdnt_symbol=None,
        gdnt_value=None,
        datums=[],
        is_ctq=False,
        confidence=0.95,
        notes=None,
        raw_json=None,
        material_condition=None,
        is_reference=False,
        sheet=1,
        thread_internal=None,
        angle_method=None,
    )
    data.update(overrides)
    return ExtractedFeature(**data)


def make_gage(**overrides) -> Gage:
    data = dict(
        id=1,
        gage_id="MIC-001",
        name="Outside micrometer 0-1 in",
        gage_type="micrometer",
        units="in",
        range_min=0.0,
        range_max=1.0,
        resolution=0.00005,
        uncertainty=0.00008,
        calibration_due=date.today() + timedelta(days=90),
        location="Crib A",
        status="available",
        notes=None,
    )
    data.update(overrides)
    return Gage(**data)


def make_match(
    gage: Gage | None,
    ten_to_one_ok: bool = True,
    range_ok: bool = True,
) -> GageMatchResult:
    selected = None
    if gage is not None:
        selected = GageCandidate(
            gage_id=gage.id,
            asset_id=gage.gage_id,
            name=gage.name,
            gage_type=gage.gage_type,
            score=80.0,
            covers_range=range_ok,
            passes_ten_to_one=ten_to_one_ok,
            rationale="test",
        )
    return GageMatchResult(
        selected=selected,
        candidates=[selected] if selected else [],
        rationale="test match",
        ten_to_one_ok=ten_to_one_ok,
        range_ok=range_ok,
    )
