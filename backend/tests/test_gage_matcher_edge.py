from app.services.gage_matcher import match_feature
from tests.helpers import make_feature, make_gage


def inventory():
    return [
        make_gage(id=1, gage_id="MIC-001", gage_type="micrometer", range_min=0, range_max=1),
        make_gage(id=2, gage_id="CMM-01", name="Bridge CMM", gage_type="cmm", range_min=0, range_max=24, resolution=0.00002, uncertainty=0.00004),
        make_gage(id=3, gage_id="THD-M6", name="Plug M6", gage_type="thread_plug", units="mm", range_min=5.8, range_max=6.2, resolution=0.005, uncertainty=0.004),
        make_gage(id=4, gage_id="THDR-0750", name="Ring 3/4-16", gage_type="thread_ring", range_min=0.74, range_max=0.76, resolution=0.0002, uncertainty=0.0002),
        make_gage(id=5, gage_id="SINE-01", name="Sine bar", gage_type="sine_bar", units="deg", range_min=0, range_max=60, resolution=0.02, uncertainty=0.03),
        make_gage(id=6, gage_id="PROT-01", name="Protractor", gage_type="protractor", units="deg", range_min=0, range_max=360, resolution=0.05, uncertainty=0.08),
        make_gage(id=7, gage_id="CAL-006", name="Caliper", gage_type="caliper", range_min=0, range_max=6, resolution=0.0005, uncertainty=0.001),
    ]


def test_internal_thread_prefers_plug():
    feature = make_feature(
        characteristic="M6x1-6H internal thread",
        feature_type="thread",
        nominal=6.0,
        unit="mm",
        thread_internal=True,
        tolerance_plus=0.1,
        tolerance_minus=-0.1,
    )
    result = match_feature(feature, inventory())
    assert result.selected is not None
    assert result.selected.gage_type == "thread_plug"


def test_external_thread_prefers_ring():
    feature = make_feature(
        characteristic="3/4-16 UNF-2A external thread",
        feature_type="thread",
        nominal=0.75,
        thread_internal=False,
        tolerance_plus=0.005,
        tolerance_minus=-0.005,
    )
    result = match_feature(feature, inventory())
    assert result.selected is not None
    assert result.selected.gage_type == "thread_ring"


def test_angle_prefers_sine_bar_or_cmm():
    feature = make_feature(
        characteristic="Chamfer angle",
        feature_type="angle",
        nominal=15.0,
        unit="deg",
        angle_method="sine_bar",
        tolerance_plus=0.25,
        tolerance_minus=-0.25,
    )
    result = match_feature(feature, inventory())
    assert result.selected is not None
    assert result.selected.gage_type in {"sine_bar", "cmm", "protractor"}
    assert result.range_ok is True
