from app.services.gage_matcher import match_feature
from tests.helpers import make_feature, make_gage


def inventory():
    return [
        make_gage(id=1, gage_id="MIC-001", gage_type="micrometer", range_min=0, range_max=1, resolution=0.00005, uncertainty=0.00008),
        make_gage(id=2, gage_id="MIC-002", name="Mic 1-2", gage_type="micrometer", range_min=1, range_max=2, resolution=0.0001, uncertainty=0.00015),
        make_gage(id=3, gage_id="CAL-006", name="Caliper 6in", gage_type="caliper", range_min=0, range_max=6, resolution=0.0005, uncertainty=0.001),
        make_gage(id=4, gage_id="CAL-012", name="Caliper 12in", gage_type="caliper", range_min=0, range_max=12, resolution=0.001, uncertainty=0.0015),
        make_gage(id=5, gage_id="PIN-A", name="Pin set A", gage_type="pin_gage", range_min=0.011, range_max=0.250, resolution=0.0001, uncertainty=0.00005),
        make_gage(id=6, gage_id="PIN-B", name="Pin set B", gage_type="pin_gage", range_min=0.251, range_max=0.500, resolution=0.0001, uncertainty=0.00005),
        make_gage(id=7, gage_id="CMM-01", name="Bridge CMM", gage_type="cmm", range_min=0, range_max=24, resolution=0.00002, uncertainty=0.00004),
        make_gage(id=8, gage_id="HG-012", name="Height gage", gage_type="height_gage", range_min=0, range_max=12, resolution=0.0005, uncertainty=0.0008),
        make_gage(id=9, gage_id="BG-001", name="Bore gage", gage_type="bore_gage", range_min=0.50, range_max=1.00, resolution=0.0001, uncertainty=0.00015),
        make_gage(id=10, gage_id="MIC-M25", name="Mic 0-25mm", gage_type="micrometer", units="mm", range_min=0, range_max=25, resolution=0.001, uncertainty=0.002),
    ]


def test_ten_to_one_prefers_capable_micrometer_over_coarse_caliper():
    feature = make_feature(nominal=0.75, tolerance_plus=0.002, tolerance_minus=-0.002)  # band 0.004, 10% = 0.0004
    result = match_feature(feature, inventory())
    assert result.selected is not None
    assert result.selected.passes_ten_to_one is True
    selected = next(g for g in inventory() if g.id == result.selected.gage_id)
    band = 0.004
    assert selected.resolution <= band * 0.10 + 1e-12
    assert selected.uncertainty <= band * 0.10 + 1e-12


def test_range_coverage_selects_gage_that_covers_nominal():
    feature = make_feature(nominal=1.5, tolerance_plus=0.005, tolerance_minus=-0.005)
    result = match_feature(feature, inventory())
    assert result.selected is not None
    assert result.range_ok is True
    selected = next(g for g in inventory() if g.id == result.selected.gage_id)
    assert selected.range_min <= 1.5 <= selected.range_max


def test_hole_prefers_pin_gage():
    feature = make_feature(
        characteristic="Pivot hole diameter",
        feature_type="hole",
        nominal=0.250,
        tolerance_plus=0.0005,
        tolerance_minus=-0.0005,
        is_ctq=True,
    )
    result = match_feature(feature, inventory())
    assert result.selected is not None
    assert result.selected.gage_type in {"pin_gage", "cmm"}
    assert result.range_ok is True
    assert result.ten_to_one_ok is True


def test_tight_tolerance_prefers_cmm():
    feature = make_feature(
        characteristic="Seal land",
        feature_type="diameter",
        nominal=0.800,
        tolerance_plus=0.0002,
        tolerance_minus=-0.0002,
        is_ctq=True,
    )
    result = match_feature(feature, inventory())
    assert result.selected is not None
    assert result.selected.gage_type == "cmm"
    assert result.ten_to_one_ok is True


def test_gdnt_position_prefers_cmm():
    feature = make_feature(
        characteristic="Hole position",
        feature_type="gdnt_position",
        nominal=0.250,
        tolerance_plus=None,
        tolerance_minus=None,
        gdnt_symbol="position",
        gdnt_value=0.005,
        datums=["A", "B", "C"],
        is_ctq=True,
    )
    result = match_feature(feature, inventory())
    assert result.selected is not None
    assert result.selected.gage_type == "cmm"


def test_out_of_range_nominal_has_no_covering_match():
    feature = make_feature(nominal=36.0, tolerance_plus=0.06, tolerance_minus=-0.06)
    result = match_feature(feature, inventory())
    assert result.range_ok is False


def test_metric_feature_matches_metric_gage_or_converts():
    feature = make_feature(nominal=20.0, unit="mm", tolerance_plus=0.02, tolerance_minus=-0.02)
    result = match_feature(feature, inventory())
    assert result.selected is not None
    assert result.range_ok is True


def test_candidates_are_ranked():
    feature = make_feature(nominal=0.5, tolerance_plus=0.005, tolerance_minus=-0.005)
    result = match_feature(feature, inventory())
    scores = [c.score for c in result.candidates]
    assert scores == sorted(scores, reverse=True)
    assert result.rationale
