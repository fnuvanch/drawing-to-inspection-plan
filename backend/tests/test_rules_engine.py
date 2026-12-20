from app.services.rules_engine import (
    RuleContext,
    catalog,
    evaluate_feature,
    requires_human_review,
    rule_bilateral_unilateral,
    rule_ctq_capable_gage,
    rule_ctq_sample_plan,
    rule_datum_reference,
    rule_gage_range,
    rule_gdnt_position_cmm,
    rule_low_confidence,
    rule_missing_tolerance,
    rule_no_gage,
    rule_pin_gage_for_holes,
    rule_ten_to_one,
    rule_units_consistent,
)
from tests.helpers import make_feature, make_gage, make_match


def ctx_for(feature, gage, match=None, drawing_units="in", sample_size="AQL 1.0 / Level II", sample_frequency="Each lot", gages=None):
    match = match or make_match(gage)
    return RuleContext(
        feature=feature,
        match=match,
        selected_gage=gage,
        drawing_units=drawing_units,
        sample_size=sample_size,
        sample_frequency=sample_frequency,
        all_gages=gages or ([gage] if gage else []),
    )


def test_catalog_has_at_least_ten_rules():
    items = catalog()
    assert len(items) >= 10
    ids = {item.rule_id for item in items}
    assert "LOW_CONFIDENCE_EXTRACTION" in ids
    assert "TEN_TO_ONE_RULE" in ids
    assert "NO_GAGE_AVAILABLE" in ids


def test_low_confidence_pass_and_fail():
    gage = make_gage()
    ok = rule_low_confidence(ctx_for(make_feature(confidence=0.91), gage))
    bad = rule_low_confidence(ctx_for(make_feature(confidence=0.61), gage))
    assert ok.result == "pass"
    assert ok.requires_review is False
    assert bad.result == "fail"
    assert bad.requires_review is True


def test_missing_tolerance_pass_and_fail():
    gage = make_gage()
    ok = rule_missing_tolerance(ctx_for(make_feature(), gage))
    missing = rule_missing_tolerance(
        ctx_for(make_feature(tolerance_plus=None, tolerance_minus=None, gdnt_value=None), gage)
    )
    gdnt_ok = rule_missing_tolerance(
        ctx_for(
            make_feature(
                tolerance_plus=None,
                tolerance_minus=None,
                gdnt_symbol="flatness",
                gdnt_value=0.002,
                feature_type="gdnt_flatness",
            ),
            gage,
        )
    )
    assert ok.result == "pass"
    assert missing.result == "fail"
    assert gdnt_ok.result == "pass"


def test_ctq_requires_capable_gage():
    capable = make_gage()
    weak = make_gage(id=2, gage_id="CAL-012", gage_type="caliper", resolution=0.001, uncertainty=0.0015, range_max=12)
    feature = make_feature(is_ctq=True, nominal=0.5, tolerance_plus=0.0005, tolerance_minus=-0.0005)
    passed = rule_ctq_capable_gage(ctx_for(feature, capable, make_match(capable, True, True), sample_size="100%", sample_frequency="Each piece"))
    failed = rule_ctq_capable_gage(ctx_for(feature, weak, make_match(weak, False, True), sample_size="100%", sample_frequency="Each piece"))
    none = rule_ctq_capable_gage(ctx_for(feature, None, make_match(None, False, False)))
    non_ctq = rule_ctq_capable_gage(ctx_for(make_feature(is_ctq=False), weak, make_match(weak, False, True)))
    assert passed.result == "pass"
    assert failed.result == "fail"
    assert none.result == "fail"
    assert non_ctq.result == "pass"


def test_gage_range_coverage():
    gage = make_gage(range_min=0.0, range_max=1.0)
    inside = rule_gage_range(ctx_for(make_feature(nominal=0.75), gage, make_match(gage, True, True)))
    outside = rule_gage_range(ctx_for(make_feature(nominal=1.5), gage, make_match(gage, True, False)))
    assert inside.result == "pass"
    assert outside.result == "fail"


def test_ten_to_one_rule():
    feature = make_feature(tolerance_plus=0.005, tolerance_minus=-0.005)  # band 0.010, 10% = 0.001
    good = make_gage(resolution=0.0001, uncertainty=0.0002)
    bad = make_gage(id=3, gage_id="CAL-006", gage_type="caliper", resolution=0.0005, uncertainty=0.0015)
    assert rule_ten_to_one(ctx_for(feature, good)).result == "pass"
    failed = rule_ten_to_one(ctx_for(feature, bad))
    assert failed.result == "fail"
    assert failed.requires_review is True


def test_gdnt_position_needs_cmm():
    feature = make_feature(
        feature_type="gdnt_position",
        gdnt_symbol="position",
        gdnt_value=0.005,
        datums=["A", "B", "C"],
        tolerance_plus=None,
        tolerance_minus=None,
    )
    cmm = make_gage(id=10, gage_id="CMM-01", gage_type="cmm", range_max=24, resolution=0.00002, uncertainty=0.00004)
    mic = make_gage()
    assert rule_gdnt_position_cmm(ctx_for(feature, cmm)).result == "pass"
    assert rule_gdnt_position_cmm(ctx_for(feature, mic)).result == "fail"
    linear = rule_gdnt_position_cmm(ctx_for(make_feature(), mic))
    assert linear.result == "pass"


def test_pin_gage_for_holes():
    hole = make_feature(
        characteristic="Pivot hole diameter",
        feature_type="hole",
        nominal=0.25,
        tolerance_plus=0.0005,
        tolerance_minus=-0.0005,
    )
    pin = make_gage(id=4, gage_id="PIN-A", name="Pin set", gage_type="pin_gage", range_min=0.011, range_max=0.250, resolution=0.0001, uncertainty=0.00005)
    caliper = make_gage(id=5, gage_id="CAL-006", gage_type="caliper", range_max=6, resolution=0.0005, uncertainty=0.001)
    loose = make_feature(characteristic="Clearance hole", feature_type="hole", nominal=0.266, tolerance_plus=0.005, tolerance_minus=-0.005)
    assert rule_pin_gage_for_holes(ctx_for(hole, pin)).result == "pass"
    assert rule_pin_gage_for_holes(ctx_for(hole, caliper)).result == "fail"
    assert rule_pin_gage_for_holes(ctx_for(loose, caliper)).result == "pass"


def test_datum_reference_present():
    missing = make_feature(
        feature_type="gdnt_position",
        gdnt_symbol="position",
        gdnt_value=0.004,
        datums=[],
        tolerance_plus=None,
        tolerance_minus=None,
    )
    present = make_feature(
        feature_type="gdnt_position",
        gdnt_symbol="position",
        gdnt_value=0.004,
        datums=["A", "B"],
        tolerance_plus=None,
        tolerance_minus=None,
    )
    gage = make_gage(gage_type="cmm", gage_id="CMM-01", range_max=24)
    assert rule_datum_reference(ctx_for(missing, gage)).result == "fail"
    assert rule_datum_reference(ctx_for(present, gage)).result == "pass"


def test_units_consistent():
    gage_in = make_gage(units="in")
    gage_mm = make_gage(id=8, gage_id="MIC-M25", units="mm", range_max=25, resolution=0.001, uncertainty=0.002)
    same = rule_units_consistent(ctx_for(make_feature(unit="in"), gage_in, drawing_units="in"))
    mismatch_feature = rule_units_consistent(ctx_for(make_feature(unit="mm"), gage_in, drawing_units="in"))
    converted = rule_units_consistent(ctx_for(make_feature(unit="in", nominal=0.5), gage_mm, drawing_units="in"))
    assert same.result == "pass"
    assert mismatch_feature.result == "fail"
    assert converted.result == "warn"


def test_bilateral_vs_unilateral():
    gage = make_gage()
    good = rule_bilateral_unilateral(ctx_for(make_feature(), gage))
    negative_plus = rule_bilateral_unilateral(ctx_for(make_feature(tolerance_plus=-0.001), gage))
    unequal = rule_bilateral_unilateral(
        ctx_for(make_feature(tolerance_plus=0.008, tolerance_minus=-0.002, tolerance_type="bilateral"), gage)
    )
    bad_uni = rule_bilateral_unilateral(
        ctx_for(make_feature(tolerance_plus=0.002, tolerance_minus=-0.002, tolerance_type="unilateral"), gage)
    )
    good_uni = rule_bilateral_unilateral(
        ctx_for(make_feature(tolerance_plus=0.002, tolerance_minus=0.0, tolerance_type="unilateral"), gage)
    )
    assert good.result == "pass"
    assert negative_plus.result == "fail"
    assert unequal.result == "warn"
    assert bad_uni.result == "fail"
    assert good_uni.result == "pass"


def test_ctq_sample_plan():
    gage = make_gage()
    ctq = make_feature(is_ctq=True)
    ok = rule_ctq_sample_plan(ctx_for(ctq, gage, sample_size="100%", sample_frequency="Each piece"))
    bad = rule_ctq_sample_plan(ctx_for(ctq, gage, sample_size="AQL 1.0 / Level II", sample_frequency="Each lot"))
    non = rule_ctq_sample_plan(ctx_for(make_feature(is_ctq=False), gage))
    assert ok.result == "pass"
    assert bad.result == "fail"
    assert non.result == "pass"


def test_no_gage_available():
    feature = make_feature(nominal=36.0)
    covering = make_gage(range_max=40.0, gage_id="TAPE-01")
    short = make_gage(range_max=12.0)
    none = rule_no_gage(ctx_for(feature, None, make_match(None, False, False), gages=[short]))
    ok = rule_no_gage(ctx_for(make_feature(nominal=0.5), covering, make_match(covering, True, True), gages=[covering]))
    overdue = make_gage(status="cal_overdue")
    warn = rule_no_gage(ctx_for(make_feature(nominal=0.5), overdue, make_match(overdue, True, True), gages=[overdue]))
    assert none.result == "fail"
    assert ok.result == "pass"
    assert warn.result == "warn"


def test_evaluate_feature_runs_all_rules_and_review_flag():
    feature = make_feature(confidence=0.5, is_ctq=True)
    gage = make_gage()
    outcomes = evaluate_feature(
        ctx_for(feature, gage, sample_size="100%", sample_frequency="Each piece")
    )
    assert len(outcomes) >= 10
    assert requires_human_review(outcomes) is True
    clean = evaluate_feature(
        ctx_for(make_feature(confidence=0.95), gage, sample_size="AQL 1.0 / Level II", sample_frequency="Each lot")
    )
    # A clean medium linear dim on a capable micrometer should not require review.
    assert requires_human_review(clean) is False
