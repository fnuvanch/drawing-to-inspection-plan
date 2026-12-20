"""Generate labeled mock engineering drawings (PNG/PDF) for the upload demo."""

from __future__ import annotations

import hashlib
import json
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont
from reportlab.lib.pagesizes import letter, landscape
from reportlab.pdfgen import canvas as pdf_canvas

from generate_shop_prints import generate_all as generate_shop_prints

PROJECT_ROOT = Path(__file__).resolve().parents[2]
SAMPLES = PROJECT_ROOT / "samples"
SAMPLE_JSON = PROJECT_ROOT / "data" / "sample_drawings"
FRONTEND_SAMPLES = PROJECT_ROOT / "frontend" / "public" / "samples"


def _font(size: int) -> ImageFont.ImageFont:
    for candidate in (
        "/System/Library/Fonts/Supplemental/Arial.ttf",
        "/Library/Fonts/Arial.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    ):
        path = Path(candidate)
        if path.exists():
            return ImageFont.truetype(str(path), size)
    return ImageFont.load_default()


def _draw_title_block(draw: ImageDraw.ImageDraw, w: int, h: int, title: str, part: str, rev: str, units: str) -> None:
    draw.rectangle([20, 20, w - 20, h - 20], outline=(20, 40, 55), width=3)
    draw.rectangle([20, h - 110, w - 20, h - 20], outline=(20, 40, 55), width=2)
    font = _font(18)
    small = _font(14)
    draw.text((36, h - 98), f"QA-101 MOCK DRAWING  |  {title}", fill=(20, 40, 55), font=font)
    draw.text((36, h - 70), f"PART {part}    REV {rev}    UNITS {units}    NOT FOR PRODUCTION", fill=(70, 80, 90), font=small)
    draw.text((36, h - 48), "Sample file for vision mock pipeline — characteristics live in JSON sidecar", fill=(70, 80, 90), font=small)


def make_bracket_png(path: Path) -> None:
    w, h = 1400, 900
    img = Image.new("RGB", (w, h), (248, 246, 240))
    draw = ImageDraw.Draw(img)
    _draw_title_block(draw, w, h, "Actuator Mounting Bracket", "BRK-4401", "C", "INCH")
    # Plate
    draw.rectangle([180, 180, 980, 620], outline=(25, 45, 60), width=3)
    draw.ellipse([520, 330, 640, 450], outline=(25, 45, 60), width=3)
    draw.ellipse([250, 250, 310, 310], outline=(25, 45, 60), width=2)
    draw.ellipse([850, 490, 910, 550], outline=(25, 45, 60), width=2)
    draw.rectangle([430, 500, 730, 560], outline=(25, 45, 60), width=2)
    font = _font(16)
    draw.text((500, 150), "4.250 ±0.005", fill=(15, 90, 90), font=font)
    draw.text((1000, 380), "2.000 ±0.010", fill=(15, 90, 90), font=font)
    draw.text((650, 370), "Ø.250 ±.0005  CTQ", fill=(160, 70, 20), font=font)
    draw.text((650, 395), "POS .005 A|B|C", fill=(160, 70, 20), font=font)
    draw.text((500, 575), ".500 ±.002", fill=(15, 90, 90), font=font)
    draw.text((180, 640), "THK .375 ±.005     DATUM A FLATNESS .002", fill=(40, 50, 60), font=font)
    img.save(path, "PNG")


def make_housing_png(path: Path) -> None:
    w, h = 1400, 900
    img = Image.new("RGB", (w, h), (248, 246, 240))
    draw = ImageDraw.Draw(img)
    _draw_title_block(draw, w, h, "Gearbox Housing", "HSG-7712", "B", "INCH")
    draw.rounded_rectangle([220, 160, 1100, 640], radius=18, outline=(25, 45, 60), width=3)
    draw.ellipse([560, 300, 760, 500], outline=(25, 45, 60), width=3)
    draw.ellipse([300, 220, 360, 280], outline=(25, 45, 60), width=2)
    draw.ellipse([960, 520, 1020, 580], outline=(25, 45, 60), width=2)
    font = _font(16)
    draw.text((500, 130), "8.500 ±0.010", fill=(15, 90, 90), font=font)
    draw.text((780, 380), "Ø1.250 ±.0004 CTQ", fill=(160, 70, 20), font=font)
    draw.text((780, 405), "POS .004  (DATUMS UNREADABLE)", fill=(160, 70, 20), font=font)
    draw.text((240, 660), "WALL 9.5 mm    LUG SPAN 36.000    PROFILE .006 A", fill=(40, 50, 60), font=font)
    img.save(path, "PNG")


def make_shaft_pdf(path: Path) -> None:
    c = pdf_canvas.Canvas(str(path), pagesize=landscape(letter))
    width, height = landscape(letter)
    c.setStrokeColorRGB(0.1, 0.18, 0.24)
    c.setLineWidth(2)
    c.rect(24, 24, width - 48, height - 48)
    c.setFont("Times-Bold", 16)
    c.drawString(40, height - 50, "QA-101 MOCK DRAWING  |  Drive Shaft")
    c.setFont("Times-Roman", 11)
    c.drawString(40, height - 68, "PART SFT-2190    REV A    UNITS MM    NOT FOR PRODUCTION")
    # Shaft body
    c.setLineWidth(2)
    y = height / 2
    c.rect(80, y - 18, 90, 36)
    c.rect(170, y - 28, 160, 56)
    c.rect(330, y - 22, 80, 44)
    c.rect(410, y - 16, 220, 32)
    c.setFont("Times-Roman", 10)
    c.setFillColorRGB(0.06, 0.35, 0.35)
    c.drawString(80, y + 50, "120.00 ±0.10")
    c.drawString(190, y + 50, "Ø25.000 ±0.008 CTQ")
    c.drawString(330, y + 50, "Ø20.000 ±0.005 CTQ")
    c.drawString(430, y - 50, "M12x1.75    KEYWAY 6.00 +0.02/0    POS Ø0.05 A|B")
    c.setFillColorRGB(0.25, 0.28, 0.32)
    c.drawString(40, 40, "Sample PDF for mock vision mapping. Characteristics are loaded from shaft_rev_a.json.")
    c.save()


def make_flange_png(path: Path) -> None:
    w, h = 1400, 900
    img = Image.new("RGB", (w, h), (248, 246, 240))
    draw = ImageDraw.Draw(img)
    _draw_title_block(draw, w, h, "Pump Adapter Flange", "FLG-3308", "A", "MM")
    cx, cy, r = 520, 400, 250
    draw.ellipse([cx - r, cy - r, cx + r, cy + r], outline=(25, 45, 60), width=3)
    draw.ellipse([cx - 70, cy - 70, cx + 70, cy + 70], outline=(25, 45, 60), width=3)
    for dx, dy in ((0, -170), (170, 0), (0, 170), (-170, 0)):
        draw.ellipse([cx + dx - 18, cy + dy - 18, cx + dx + 18, cy + dy + 18], outline=(25, 45, 60), width=2)
    draw.ellipse([cx + 95, cy - 95, cx + 125, cy - 65], outline=(25, 45, 60), width=2)
    # Side view
    draw.rectangle([980, 340, 1240, 460], outline=(25, 45, 60), width=3)
    font = _font(16)
    draw.text((430, 120), "Ø80.00 ±0.10", fill=(15, 90, 90), font=font)
    draw.text((430, 145), "THK 8.00 ±0.05", fill=(15, 90, 90), font=font)
    draw.text((600, 385), "Ø20.00 +0.05/0  CTQ", fill=(160, 70, 20), font=font)
    draw.text((600, 410), "POS Ø0.05 A|B|C", fill=(160, 70, 20), font=font)
    draw.text((180, 660), "4X Ø6.50 ±0.10    BCD 60.00 ±0.10    POS Ø0.20 A|B|C", fill=(40, 50, 60), font=font)
    draw.text((180, 688), "M8x1.25-6H    DATUM A FLATNESS 0.05", fill=(40, 50, 60), font=font)
    img.save(path, "PNG")


def make_cover_pdf(path: Path) -> None:
    c = pdf_canvas.Canvas(str(path), pagesize=landscape(letter))
    width, height = landscape(letter)
    c.setStrokeColorRGB(0.1, 0.18, 0.24)
    c.setLineWidth(2)
    c.rect(24, 24, width - 48, height - 48)
    c.setFont("Times-Bold", 16)
    c.drawString(40, height - 50, "QA-101 MOCK DRAWING  |  Inspection Cover Plate")
    c.setFont("Times-Roman", 11)
    c.drawString(40, height - 68, "PART CVR-1180    REV B    UNITS INCH    NOT FOR PRODUCTION")
    c.setLineWidth(2)
    c.rect(120, 180, 360, 240)
    for x, y in ((150, 210), (450, 210), (150, 390), (450, 390)):
        c.circle(x, y, 10)
    c.rect(250, 270, 100, 50)
    c.setFont("Times-Roman", 10)
    c.setFillColorRGB(0.06, 0.35, 0.35)
    c.drawString(120, 440, "3.000 ±0.010")
    c.drawString(500, 300, "2.000 ±0.010")
    c.drawString(250, 250, ".375 ±.005  SLOT")
    c.setFillColorRGB(0.55, 0.25, 0.08)
    c.drawString(120, 150, "4X 1/4-20 UNC-2B    POS Ø.010 A|B    CTQ")
    c.setFillColorRGB(0.25, 0.28, 0.32)
    c.drawString(120, 132, "THK .125 (NO TOL)    DATUM A FLATNESS .003    BREAK EDGES .010-.020")
    c.drawString(40, 40, "Sample PDF for mock vision mapping. Characteristics are loaded from cover_plate_rev_b.json.")
    c.save()


def write_hashes() -> None:
    mapping = {}
    for sample in SAMPLES.glob("*"):
        if sample.suffix.lower() not in {".png", ".pdf", ".jpg", ".jpeg"}:
            continue
        digest = hashlib.sha256(sample.read_bytes()).hexdigest()
        stem = sample.stem.lower()
        json_name = f"{stem}.json"
        if (SAMPLE_JSON / json_name).exists():
            mapping[digest] = json_name
    (SAMPLE_JSON / "hashes.json").write_text(json.dumps(mapping, indent=2) + "\n", encoding="utf-8")


def copy_frontend_samples() -> None:
    FRONTEND_SAMPLES.mkdir(parents=True, exist_ok=True)
    for sample in SAMPLES.glob("*"):
        if sample.suffix.lower() not in {".png", ".pdf", ".jpg", ".jpeg", ".csv"}:
            continue
        target = FRONTEND_SAMPLES / sample.name
        target.write_bytes(sample.read_bytes())


def main() -> None:
    SAMPLES.mkdir(parents=True, exist_ok=True)
    make_bracket_png(SAMPLES / "bracket_rev_c.png")
    make_housing_png(SAMPLES / "housing_rev_b.png")
    make_shaft_pdf(SAMPLES / "shaft_rev_a.pdf")
    make_flange_png(SAMPLES / "flange_rev_a.png")
    make_cover_pdf(SAMPLES / "cover_plate_rev_b.pdf")
    generate_shop_prints(SAMPLES)
    write_hashes()
    copy_frontend_samples()
    print(f"Wrote sample drawings to {SAMPLES}")


if __name__ == "__main__":
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    main()
