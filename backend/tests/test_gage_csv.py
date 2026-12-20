from app.services.gage_csv import parse_gage_csv


VALID = """gage_id,name,gage_type,units,range_min,range_max,resolution,uncertainty,status
CAL-099,Demo caliper,caliper,in,0,6,0.0005,0.001,available
"""


def test_csv_validation_accepts_valid_rows():
    rows, errors = parse_gage_csv(VALID)
    assert errors == []
    assert len(rows) == 1
    assert rows[0]["gage_id"] == "CAL-099"


def test_csv_validation_rejects_missing_columns():
    rows, errors = parse_gage_csv("gage_id,name\nA,B\n")
    assert rows == []
    assert errors
    assert "missing required columns" in errors[0]


def test_csv_validation_rejects_duplicate_and_bad_range():
    content = """gage_id,name,gage_type,units,range_min,range_max,resolution,uncertainty
PIN-1,Pin,pin_gage,in,0.5,0.2,0.0001,0.0001
PIN-1,Pin again,pin_gage,in,0.1,0.2,0.0001,0.0001
"""
    rows, errors = parse_gage_csv(content)
    assert any("range_min cannot exceed range_max" in item for item in errors)
    assert any("duplicate gage_id" in item for item in errors)


def test_csv_validation_rejects_non_numeric_resolution():
    content = """gage_id,name,gage_type,units,range_min,range_max,resolution,uncertainty
MIC-9,Mic,micrometer,in,0,1,fine,0.0001
"""
    _rows, errors = parse_gage_csv(content)
    assert any("resolution must be numeric" in item for item in errors)
