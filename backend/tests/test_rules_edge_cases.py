from app.services.rules_engine import (
    catalog,
    rule_angle_measurement_method,
    rule_angular_units_not_linear,
    rule_missing_tolerance,
    rule_mmc_material_condition,
    rule_reference_dimension,
    rule_sheet_number_present,
    rule_ten_to_one,
    rule_thread_gage_type,
)
from tests.helpers import make_feature, make_gage
from tests.test_rules_engine import ctx_for


def test_catalog_includes_new_rules():
    ids = {item.rule_id for item in catalog()}
    assert "MMC_MATERIAL_CONDITION" in ids
    assert "ANGULAR_UNITS_NOT_LINEAR" in ids
    assert "ANGLE_MEASUREMENT_METHOD" in ids
    assert "THREAD_GAGE_TYPE" in ids
    assert "REFERENCE_DIMENSION" in ids
    assert "SHEET_NUMBER_PRESENT" in ids
    assert len(ids) >= 18


def test_mmc_material_condition_pass_and_fail():
    gage = make_gage(gage_type="cmm", gage_id="CMM-01", range_max=24)
    mmc = make_feature(
        feature_type="gdnt_position",
        gdnt_symbol="position",
        gdnt_value=0.004,
        datums=["A", "B", "C"],
        material_condition="MMC",
        tolerance_plus=None,
        tolerance_minus=None,
    )
    bad = make_feature(
        feature_type="gdnt_flatness",
        gdnt_symbol="flatness",
        gdnt_value=0.001,
        material_condition="MMC",
        tolerance_plus=None,
        tolerance_minus=None,
    )
    unknown = make_feature(
        feature_type="gdnt_position",
        gdnt_symbol="position",
        gdnt_value=0.004,
        datums=["A"],
        material_condition="XYZ",
        tolerance_plus=None,
        tolerance_minus=None,
    )
    assert rule_mmc_material_condition(ctx_for(mmc, gage)).result == "pass"
    assert rule_mmc_material_condition(ctx_for(bad, gage)).result == "fail"
    assert rule_mmc_material_condition(ctx_for(unknown, gage)).result == "fail"


def test_angular_units_not_linear():
    angle = make_feature(
        characteristic="Chamfer angle",
        feature_type="angle",
        nominal=15.0,
        unit="deg",
        tolerance_plus=0.25,
        tolerance_minus=-0.25,
        angle_method="sine_bar",
    )
    sine = make_gage(id=20, gage_id="SINE-01", gage_type="sine_bar", units="deg", range_min=0, range_max=60, resolution=0.02, uncertainty=0.03)
    mic = make_gage()
    assert rule_angular_units_not_linear(ctx_for(angle, sine)).result == "pass"
    assert rule_angular_units_not_linear(ctx_for(angle, mic)).result == "fail"
    wrong_unit = make_feature(characteristic="Chamfer angle", feature_type="angle", nominal=15.0, unit="in")
    assert rule_angular_units_not_linear(ctx_for(wrong_unit, sine)).result == "fail"


def test_angle_measurement_method():
    angle = make_feature(
        characteristic="Chamfer angle",
        feature_type="angle",
        nominal=15.0,
        unit="deg",
        angle_method="sine_bar",
        tolerance_plus=0.25,
        tolerance_minus=-0.25,
    )
    sine = make_gage(id=20, gage_id="SINE-01", gage_type="sine_bar", units="deg", range_min=0, range_max=60)
    caliper = make_gage(id=3, gage_id="CAL-006", gage_type="caliper", range_max=6)
    assert rule_angle_measurement_method(ctx_for(angle, sine)).result == "pass"
    assert rule_angle_measurement_method(ctx_for(angle, caliper)).result == "fail"


def test_thread_ring_vs_plug():
    internal = make_feature(
        characteristic="M6x1-6H internal thread",
        feature_type="thread",
        nominal=6.0,
        unit="mm",
        thread_internal=True,
    )
    external = make_feature(
        characteristic="3/4-16 UNF-2A external thread",
        feature_type="thread",
        nominal=0.75,
        thread_internal=False,
    )
    plug = make_gage(id=30, gage_id="THD-M6", gage_type="thread_plug", units="mm", range_min=5.8, range_max=6.2)
    ring = make_gage(id=31, gage_id="THDR-0750", gage_type="thread_ring", range_min=0.74, range_max=0.76)
    assert rule_thread_gage_type(ctx_for(internal, plug)).result == "pass"
    assert rule_thread_gage_type(ctx_for(internal, ring)).result == "fail"
    assert rule_thread_gage_type(ctx_for(external, ring)).result == "pass"
    assert rule_thread_gage_type(ctx_for(external, plug)).result == "fail"


def test_reference_dimension_skips_missing_tolerance_and_ten_to_one():
    feature = make_feature(
        characteristic="Head diameter reference",
        feature_type="diameter",
        nominal=1.5,
        is_reference=True,
        tolerance_plus=None,
        tolerance_minus=None,
        tolerance_type="reference",
    )
    gage = make_gage(range_max=6, gage_type="caliper", gage_id="CAL-006")
    assert rule_reference_dimension(ctx_for(feature, gage)).result == "pass"
    assert rule_missing_tolerance(ctx_for(feature, gage)).result == "pass"
    assert rule_ten_to_one(ctx_for(feature, gage)).result == "pass"
    marked_ctq = make_feature(is_reference=True, is_ctq=True, tolerance_type="reference")
    assert rule_reference_dimension(ctx_for(marked_ctq, gage)).result == "warn"


def test_sheet_number_present():
    gage = make_gage()
    missing = make_feature(sheet=None)
    present = make_feature(sheet=2)
    out_of_range = make_feature(sheet=4)
    single = rule_sheet_number_present(ctx_for(missing, gage))
    assert single.result == "pass"
    multi_missing = ctx_for(missing, gage)
    multi_missing.drawing_page_count = 3
    multi_ok = ctx_for(present, gage)
    multi_ok.drawing_page_count = 3
    multi_bad = ctx_for(out_of_range, gage)
    multi_bad.drawing_page_count = 3
    assert rule_sheet_number_present(multi_missing).result == "fail"
    assert rule_sheet_number_present(multi_ok).result == "pass"
    assert rule_sheet_number_present(multi_bad).result == "fail"
