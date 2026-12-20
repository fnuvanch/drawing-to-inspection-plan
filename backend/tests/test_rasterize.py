from pathlib import Path

from app.services.rasterize import rasterize_drawing


SAMPLES = Path(__file__).resolve().parents[2] / "samples"


def test_rasterize_multipage_nist_ctc_02(tmp_path):
    source = SAMPLES / "nist_ctc_02.pdf"
    assert source.exists()
    pages = rasterize_drawing(source, tmp_path / "ctc02")
    assert len(pages) == 3
    for page in pages:
        assert page.exists()
        assert page.stat().st_size > 1000
        assert page.suffix == ".png"


def test_rasterize_png_creates_single_preview(tmp_path):
    source = SAMPLES / "bracket_rev_c.png"
    pages = rasterize_drawing(source, tmp_path / "bracket")
    assert len(pages) == 1
    assert pages[0].name == "page_1.png"


def test_rasterize_two_sheet_valve_assembly(tmp_path):
    source = SAMPLES / "valve_assy_rev_c.pdf"
    pages = rasterize_drawing(source, tmp_path / "valve")
    assert len(pages) == 2
