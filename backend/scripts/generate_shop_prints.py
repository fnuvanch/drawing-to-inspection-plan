"""Generate original portfolio-quality 2D shop prints for QA-101.

These drawings are original mockups for the demo pipeline. They are labeled
NOT FOR PRODUCTION and are not copies of OEM or NIST drawings.
"""

from __future__ import annotations

import math
from pathlib import Path

from reportlab.lib.pagesizes import letter, landscape
from reportlab.pdfgen import canvas as pdf_canvas


INK = (0.08, 0.12, 0.16)
DIM = (0.05, 0.32, 0.38)
CTQ = (0.55, 0.22, 0.08)
THIN = 0.6
MED = 1.1
THICK = 1.8


def _stroke(c: pdf_canvas.Canvas, rgb: tuple[float, float, float], width: float) -> None:
    c.setStrokeColorRGB(*rgb)
    c.setFillColorRGB(*rgb)
    c.setLineWidth(width)


def _centerline(c: pdf_canvas.Canvas, x1: float, y1: float, x2: float, y2: float) -> None:
    c.saveState()
    _stroke(c, INK, 0.4)
    c.setDash([8, 3, 1.5, 3])
    c.line(x1, y1, x2, y2)
    c.restoreState()


def _hidden(c: pdf_canvas.Canvas, x1: float, y1: float, x2: float, y2: float) -> None:
    c.saveState()
    _stroke(c, INK, 0.5)
    c.setDash([4, 2.5])
    c.line(x1, y1, x2, y2)
    c.restoreState()


def _arrow(c: pdf_canvas.Canvas, x: float, y: float, angle_deg: float, size: float = 6) -> None:
    rad = math.radians(angle_deg)
    x2 = x - size * math.cos(rad - 0.35)
    y2 = y - size * math.sin(rad - 0.35)
    x3 = x - size * math.cos(rad + 0.35)
    y3 = y - size * math.sin(rad + 0.35)
    path = c.beginPath()
    path.moveTo(x, y)
    path.lineTo(x2, y2)
    path.lineTo(x3, y3)
    path.close()
    c.drawPath(path, fill=1, stroke=0)


def _hdim(c: pdf_canvas.Canvas, x1: float, x2: float, y: float, text: str, ext_y: float) -> None:
    _stroke(c, DIM, 0.5)
    c.line(x1, ext_y, x1, y)
    c.line(x2, ext_y, x2, y)
    c.line(x1, y, x2, y)
    _arrow(c, x1, y, 180)
    _arrow(c, x2, y, 0)
    c.setFillColorRGB(*DIM)
    c.setFont("Times-Roman", 8)
    c.drawCentredString((x1 + x2) / 2, y + 3, text)


def _vdim(c: pdf_canvas.Canvas, y1: float, y2: float, x: float, text: str, ext_x: float) -> None:
    _stroke(c, DIM, 0.5)
    c.line(ext_x, y1, x, y1)
    c.line(ext_x, y2, x, y2)
    c.line(x, y1, x, y2)
    _arrow(c, x, y1, 270)
    _arrow(c, x, y2, 90)
    c.saveState()
    c.setFillColorRGB(*DIM)
    c.setFont("Times-Roman", 8)
    c.translate(x - 4, (y1 + y2) / 2)
    c.rotate(90)
    c.drawCentredString(0, 0, text)
    c.restoreState()


def _balloon(c: pdf_canvas.Canvas, x: float, y: float, number: str) -> None:
    _stroke(c, INK, 0.8)
    c.circle(x, y, 8, stroke=1, fill=0)
    c.setFillColorRGB(*INK)
    c.setFont("Times-Bold", 8)
    c.drawCentredString(x, y - 3, number)


def _datum(c: pdf_canvas.Canvas, x: float, y: float, letter: str, pointing: str = "up") -> None:
    _stroke(c, INK, 0.9)
    if pointing == "up":
        path = c.beginPath()
        path.moveTo(x, y)
        path.lineTo(x - 6, y - 10)
        path.lineTo(x + 6, y - 10)
        path.close()
        c.drawPath(path, fill=1, stroke=0)
        c.rect(x - 8, y - 26, 16, 16, stroke=1, fill=0)
        c.setFillColorRGB(*INK)
        c.setFont("Times-Bold", 9)
        c.drawCentredString(x, y - 22, letter)
    else:
        path = c.beginPath()
        path.moveTo(x, y)
        path.lineTo(x - 10, y - 6)
        path.lineTo(x - 10, y + 6)
        path.close()
        c.drawPath(path, fill=1, stroke=0)
        c.rect(x - 28, y - 8, 16, 16, stroke=1, fill=0)
        c.setFillColorRGB(*INK)
        c.setFont("Times-Bold", 9)
        c.drawCentredString(x - 20, y - 4, letter)


def _fcf(c: pdf_canvas.Canvas, x: float, y: float, cells: list[str]) -> None:
    _stroke(c, INK, 0.8)
    widths = [max(18, 6 * len(cell) + 8) for cell in cells]
    height = 14
    cursor = x
    c.setFillColorRGB(1, 1, 1)
    for width, cell in zip(widths, cells):
        c.rect(cursor, y, width, height, stroke=1, fill=1)
        c.setFillColorRGB(*INK)
        c.setFont("Times-Bold", 7.5)
        c.drawCentredString(cursor + width / 2, y + 4, cell)
        cursor += width
        c.setFillColorRGB(1, 1, 1)


def _leader(c: pdf_canvas.Canvas, x1: float, y1: float, x2: float, y2: float) -> None:
    _stroke(c, INK, 0.5)
    c.line(x1, y1, x2, y2)
    angle = math.degrees(math.atan2(y1 - y2, x1 - x2))
    _arrow(c, x1, y1, angle, size=5)


def _watermark(c: pdf_canvas.Canvas, width: float, height: float) -> None:
    c.saveState()
    c.setFillColorRGB(0.75, 0.18, 0.16)
    c.setFillAlpha(0.12)
    c.setFont("Times-Bold", 42)
    c.translate(width / 2, height / 2)
    c.rotate(28)
    c.drawCentredString(0, 0, "NOT FOR PRODUCTION")
    c.restoreState()


def _border_and_title(
    c: pdf_canvas.Canvas,
    width: float,
    height: float,
    title: str,
    part: str,
    rev: str,
    units: str,
    sheet: int,
    sheets: int,
    material: str,
) -> None:
    _stroke(c, INK, 1.6)
    c.rect(18, 18, width - 36, height - 36, stroke=1, fill=0)
    _stroke(c, INK, 0.7)
    c.rect(24, 24, width - 48, height - 48, stroke=1, fill=0)
    # Title block
    tb_x, tb_y, tb_w, tb_h = width - 318, 24, 294, 92
    c.rect(tb_x, tb_y, tb_w, tb_h, stroke=1, fill=0)
    c.line(tb_x, tb_y + 62, tb_x + tb_w, tb_y + 62)
    c.line(tb_x, tb_y + 32, tb_x + tb_w, tb_y + 32)
    c.line(tb_x + 150, tb_y, tb_x + 150, tb_y + 62)
    c.line(tb_x + 214, tb_y, tb_x + 214, tb_y + 32)
    c.setFillColorRGB(*INK)
    c.setFont("Times-Bold", 8)
    c.drawString(tb_x + 6, tb_y + 78, "QA-101 PILOT  ·  ACME MOTION SYSTEMS")
    c.setFont("Times-Bold", 10)
    c.drawString(tb_x + 6, tb_y + 66, title.upper())
    c.setFont("Times-Roman", 7.5)
    c.drawString(tb_x + 6, tb_y + 50, f"PART NO.  {part}")
    c.drawString(tb_x + 6, tb_y + 38, f"MATERIAL  {material}")
    c.drawString(tb_x + 156, tb_y + 50, f"REV  {rev}")
    c.drawString(tb_x + 156, tb_y + 38, f"UNITS  {units}")
    c.drawString(tb_x + 6, tb_y + 18, "THIRD ANGLE")
    c.drawString(tb_x + 80, tb_y + 18, "SCALE  1:1")
    c.drawString(tb_x + 156, tb_y + 18, f"SHEET  {sheet} OF {sheets}")
    c.drawString(tb_x + 220, tb_y + 18, "QA  REL")
    c.setFont("Times-Italic", 7)
    c.drawString(tb_x + 6, tb_y + 6, "ORIGINAL DEMO PRINT  ·  NOT FOR PRODUCTION")
    # Revision table
    c.rect(24, 24, 210, 48, stroke=1, fill=0)
    c.line(24, 56, 234, 56)
    c.line(24, 40, 234, 40)
    c.setFont("Times-Bold", 7)
    c.drawString(28, 60, "REV")
    c.drawString(52, 60, "DESCRIPTION")
    c.drawString(160, 60, "DATE")
    c.drawString(196, 60, "APPR")
    c.setFont("Times-Roman", 7)
    c.drawString(28, 44, rev)
    c.drawString(52, 44, "Released for inspection pilot")
    c.drawString(160, 44, "2026-03-12")
    c.drawString(200, 44, "QE")
    c.drawString(28, 28, "—")
    c.drawString(52, 28, "Initial concept")
    c.drawString(160, 28, "2026-01-08")
    c.drawString(200, 28, "—")
    _watermark(c, width, height)


def _notes(c: pdf_canvas.Canvas, x: float, y: float, lines: list[str]) -> None:
    c.setFillColorRGB(*INK)
    c.setFont("Times-Bold", 8)
    c.drawString(x, y, "NOTES:")
    c.setFont("Times-Roman", 7.5)
    for index, line in enumerate(lines, start=1):
        c.drawString(x, y - 12 * index, f"{index}. {line}")


def make_manifold(path: Path) -> None:
    c = pdf_canvas.Canvas(str(path), pagesize=landscape(letter))
    width, height = landscape(letter)
    _border_and_title(
        c, width, height, "Hydraulic Manifold Housing", "MFD-5520", "A", "INCH", 1, 1, "6061-T6 AL"
    )
    # Front view body
    _stroke(c, INK, THICK)
    c.roundRect(90, 210, 340, 250, 8, stroke=1, fill=0)
    # Counterbore / ports
    _stroke(c, INK, MED)
    c.circle(180, 360, 28, stroke=1, fill=0)
    c.circle(180, 360, 18, stroke=1, fill=0)
    c.circle(340, 360, 22, stroke=1, fill=0)
    c.circle(340, 360, 14, stroke=1, fill=0)
    # Dowel holes
    c.circle(130, 250, 7, stroke=1, fill=0)
    c.circle(390, 250, 7, stroke=1, fill=0)
    c.circle(130, 420, 7, stroke=1, fill=0)
    c.circle(390, 420, 7, stroke=1, fill=0)
    _centerline(c, 180, 320, 180, 400)
    _centerline(c, 140, 360, 220, 360)
    _centerline(c, 340, 328, 340, 392)
    _centerline(c, 308, 360, 372, 360)
    _centerline(c, 90, 335, 430, 335)
    # Side view
    _stroke(c, INK, THICK)
    c.rect(500, 250, 90, 170, stroke=1, fill=0)
    _hidden(c, 518, 250, 518, 420)
    _hidden(c, 572, 250, 572, 420)
    _centerline(c, 545, 240, 545, 430)
    # Top view
    _stroke(c, INK, THICK)
    c.rect(90, 470, 340, 70, stroke=1, fill=0)
    _stroke(c, INK, MED)
    c.circle(180, 505, 18, stroke=1, fill=0)
    c.circle(340, 505, 14, stroke=1, fill=0)
    _centerline(c, 180, 468, 180, 542)
    _centerline(c, 340, 468, 340, 542)

    _hdim(c, 90, 430, 188, "6.500 ±0.005", 210)
    _vdim(c, 210, 460, 68, "4.250 ±0.005", 90)
    _hdim(c, 500, 590, 228, "1.750 ±0.003", 250)
    c.setFillColorRGB(*CTQ)
    c.setFont("Times-Bold", 8)
    c.drawString(214, 392, "Ø.3750 ±.0004  CTQ")
    c.drawString(214, 382, "PIN GAGE")
    _fcf(c, 214, 360, ["POS", "Ø.004(M)", "A", "B", "C"])
    _leader(c, 198, 378, 214, 372)
    c.setFillColorRGB(*DIM)
    c.setFont("Times-Roman", 8)
    c.drawString(368, 392, "Ø.312 ±.002")
    _fcf(c, 368, 372, ["POS", "Ø.008(M)", "A", "B", "C"])
    c.setFillColorRGB(*INK)
    c.setFont("Times-Roman", 8)
    c.drawString(108, 232, "4X Ø.1875 ±.0005  DOWEL  CTQ")
    _fcf(c, 108, 214, ["POS", "Ø.003(M)", "A", "B", "C"])
    c.setFillColorRGB(*DIM)
    c.drawString(500, 430, "THK 1.750 ±.003")
    c.setFillColorRGB(*INK)
    c.setFont("Times-Roman", 8)
    c.drawString(500, 448, "DATUM A  FLATNESS .001")

    _datum(c, 260, 210, "A", "up")
    _datum(c, 90, 335, "B", "left")
    _datum(c, 430, 250, "C", "left")
    _balloon(c, 160, 400, "1")
    _balloon(c, 360, 400, "2")
    _balloon(c, 118, 268, "3")
    _balloon(c, 250, 200, "4")
    _balloon(c, 545, 430, "5")

    _notes(
        c,
        500,
        200,
        [
            "INTERPRET GD&T PER ASME Y14.5-2018.",
            "DATUM A IS THE PRIMARY MOUNTING FACE.",
            "4X DOWEL HOLES ARE CTQ; INSPECT WITH PIN GAGE.",
            "POSITION AT MMC; BONUS TOLERANCE APPLIES.",
            "BREAK ALL EDGES .010-.020.",
            "REMOVE BURRS; NO RAISED METAL IN PORTS.",
        ],
    )
    c.showPage()
    c.save()


def make_spindle(path: Path) -> None:
    c = pdf_canvas.Canvas(str(path), pagesize=landscape(letter))
    width, height = landscape(letter)
    _border_and_title(
        c, width, height, "Precision Spindle Shaft", "SPN-7741", "B", "INCH", 1, 1, "4340 STEEL"
    )
    y = 340
    _stroke(c, INK, THICK)
    # Turned profile
    c.rect(90, y - 16, 70, 32, stroke=1, fill=0)
    c.rect(160, y - 28, 150, 56, stroke=1, fill=0)
    c.rect(310, y - 22, 80, 44, stroke=1, fill=0)
    c.rect(390, y - 18, 160, 36, stroke=1, fill=0)
    # Thread representation
    _stroke(c, INK, 0.5)
    for x in range(400, 545, 6):
        c.line(x, y - 18, x + 3, y + 18)
    _centerline(c, 70, y, 570, y)
    _centerline(c, 235, y - 40, 235, y + 40)
    # End view
    _stroke(c, INK, THICK)
    c.circle(640, 340, 42, stroke=1, fill=0)
    _stroke(c, INK, MED)
    c.circle(640, 340, 18, stroke=1, fill=0)
    _centerline(c, 590, 340, 690, 340)
    _centerline(c, 640, 290, 640, 390)
    # Angle feature: chamfer / taper callout with 15 deg
    _stroke(c, INK, MED)
    c.line(310, y + 22, 330, y + 36)
    c.line(310, y - 22, 330, y - 36)
    _stroke(c, DIM, 0.5)
    c.line(318, y + 28, 360, y + 70)
    c.setFillColorRGB(*DIM)
    c.setFont("Times-Roman", 8)
    c.drawString(362, y + 68, "15.00° ±0.25°")
    c.setFont("Times-Italic", 7)
    c.drawString(362, y + 58, "SINE BAR")

    _hdim(c, 90, 550, 250, "8.750 ±0.005", 312)
    _hdim(c, 160, 310, 400, "3.250 ±0.002", 368)
    c.setFillColorRGB(*CTQ)
    c.setFont("Times-Bold", 8)
    c.drawString(175, 385, "Ø1.2500 ±.0003  CTQ")
    _fcf(c, 175, 366, ["POS", "Ø.002", "A", "B"])
    c.setFillColorRGB(*DIM)
    c.setFont("Times-Roman", 8)
    c.drawString(400, 385, "Ø.875 ±.001")
    c.setFillColorRGB(*CTQ)
    c.setFont("Times-Bold", 8)
    c.drawString(400, 300, "3/4-16 UNF-2A  CTQ")
    c.setFillColorRGB(*INK)
    c.setFont("Times-Roman", 8)
    c.drawString(90, 300, "Ø.625 ±.002")
    c.setFillColorRGB(*DIM)
    c.drawString(600, 400, "(Ø1.500 REF)")
    c.setFillColorRGB(*INK)
    c.drawString(600, 280, "Ø.500 ±.002  CENTER")
    _datum(c, 235, y - 28, "A", "up")
    _datum(c, 90, y, "B", "left")
    _balloon(c, 235, 400, "1")
    _balloon(c, 350, 400, "2")
    _balloon(c, 470, 300, "3")
    _balloon(c, 350, y + 80, "4")
    _balloon(c, 640, 400, "5")
    _notes(
        c,
        90,
        200,
        [
            "INTERPRET GD&T PER ASME Y14.5-2018.",
            "DATUM A IS THE BEARING JOURNAL AXIS; DATUM B IS THE SHOULDER FACE.",
            "EXTERNAL THREAD INSPECT WITH 3/4-16 UNF-2A RING GAGE.",
            "15° CHAMFER ANGLE INSPECT WITH SINE BAR; DO NOT USE A LINEAR MICROMETER.",
            "DIMENSIONS IN PARENTHESES ARE REFERENCE ONLY.",
            "BREAK EDGES .005-.015. MAG PARTICLE INSPECT AFTER GRIND.",
        ],
    )
    c.showPage()
    c.save()


def _valve_sheet_1(c: pdf_canvas.Canvas, width: float, height: float) -> None:
    _border_and_title(
        c, width, height, "Metering Valve Assembly", "VLV-9012", "C", "MM", 1, 2, "SEE BOM"
    )
    # Assembly outline
    _stroke(c, INK, THICK)
    c.roundRect(80, 230, 280, 220, 6, stroke=1, fill=0)
    _stroke(c, INK, MED)
    c.rect(130, 280, 180, 120, stroke=1, fill=0)
    c.circle(220, 340, 36, stroke=1, fill=0)
    c.circle(220, 340, 16, stroke=1, fill=0)
    c.rect(360, 300, 70, 80, stroke=1, fill=0)
    _centerline(c, 220, 250, 220, 430)
    _centerline(c, 140, 340, 300, 340)
    _hidden(c, 360, 320, 430, 320)
    _hidden(c, 360, 360, 430, 360)
    # BOM
    _stroke(c, INK, 0.8)
    c.rect(500, 300, 250, 180, stroke=1, fill=0)
    c.line(500, 456, 750, 456)
    c.setFillColorRGB(*INK)
    c.setFont("Times-Bold", 8)
    c.drawString(508, 464, "BILL OF MATERIALS")
    headers = [("ITEM", 508), ("PART", 548), ("DESCRIPTION", 610), ("QTY", 720)]
    for label, x in headers:
        c.drawString(x, 442, label)
    c.setFont("Times-Roman", 8)
    rows = [
        ("1", "VLV-9012-1", "VALVE BODY", "1"),
        ("2", "VLV-9012-2", "SPOOL", "1"),
        ("3", "VLV-9012-3", "END CAP", "1"),
        ("4", "M6x1-6H", "CAP SCREW", "4"),
        ("5", "AS568-012", "O-RING", "2"),
    ]
    y = 424
    for item, part, desc, qty in rows:
        c.drawString(512, y, item)
        c.drawString(548, y, part)
        c.drawString(610, y, desc)
        c.drawString(726, y, qty)
        y -= 18
    _hdim(c, 80, 360, 208, "120.00 ±0.10", 230)
    _vdim(c, 230, 450, 58, "95.00 ±0.10", 80)
    c.setFillColorRGB(*CTQ)
    c.setFont("Times-Bold", 8)
    c.drawString(250, 370, "Ø18.00 +0.02/0  CTQ")
    _fcf(c, 250, 350, ["POS", "Ø0.10(M)", "A", "B", "C"])
    c.setFillColorRGB(*DIM)
    c.setFont("Times-Roman", 8)
    c.drawString(80, 470, "ASSEMBLY LENGTH 120.00 ±0.10")
    c.setFillColorRGB(*INK)
    c.drawString(500, 280, "4X M6x1-6H  INTERNAL THREAD")
    _fcf(c, 500, 258, ["POS", "Ø0.25", "A", "B"])
    _datum(c, 220, 230, "A", "up")
    _datum(c, 80, 340, "B", "left")
    _datum(c, 360, 300, "C", "left")
    _balloon(c, 250, 400, "1")
    _balloon(c, 220, 300, "2")
    _balloon(c, 400, 390, "3")
    _balloon(c, 140, 250, "4")
    _notes(
        c,
        80,
        180,
        [
            "SHEET 1 IS THE ASSEMBLY. DETAIL CHARACTERISTICS CONTINUE ON SHEET 2.",
            "INTERPRET GD&T PER ASME Y14.5-2018. UNITS MILLIMETRES.",
            "INTERNAL M6 THREADS INSPECT WITH PLUG GAGE.",
            "TORQUE CAP SCREWS TO 8 N·m AFTER LEAK TEST.",
        ],
    )


def _valve_sheet_2(c: pdf_canvas.Canvas, width: float, height: float) -> None:
    _border_and_title(
        c, width, height, "Metering Valve Body Detail", "VLV-9012", "C", "MM", 2, 2, "316 SS"
    )
    _stroke(c, INK, THICK)
    c.rect(100, 240, 300, 200, stroke=1, fill=0)
    _stroke(c, INK, MED)
    c.circle(180, 340, 28, stroke=1, fill=0)
    c.circle(320, 340, 28, stroke=1, fill=0)
    c.circle(250, 300, 12, stroke=1, fill=0)
    c.circle(250, 380, 12, stroke=1, fill=0)
    _centerline(c, 180, 300, 180, 380)
    _centerline(c, 140, 340, 220, 340)
    _centerline(c, 320, 300, 320, 380)
    _centerline(c, 280, 340, 360, 340)
    # Section A-A
    _stroke(c, INK, THICK)
    c.rect(460, 250, 70, 180, stroke=1, fill=0)
    c.saveState()
    c.setStrokeColorRGB(*INK)
    c.setLineWidth(0.4)
    for offset in range(0, 180, 8):
        c.line(460, 250 + offset, 530, 270 + offset)
    c.restoreState()
    _stroke(c, INK, MED)
    c.rect(478, 300, 34, 80, stroke=1, fill=0)
    c.setFillColorRGB(*INK)
    c.setFont("Times-Bold", 9)
    c.drawString(468, 440, "SECTION A-A")
    _hdim(c, 100, 400, 218, "80.00 ±0.05", 240)
    _vdim(c, 240, 440, 78, "55.00 ±0.05", 100)
    c.setFillColorRGB(*CTQ)
    c.setFont("Times-Bold", 8)
    c.drawString(200, 372, "2X Ø12.00 ±0.01  CTQ")
    _fcf(c, 200, 352, ["POS", "Ø0.05(M)", "A", "B", "C"])
    c.setFillColorRGB(*DIM)
    c.setFont("Times-Roman", 8)
    c.drawString(268, 292, "2X M6x1-6H")
    c.drawString(460, 230, "WALL 6.00 ±0.05")
    c.setFillColorRGB(*INK)
    c.drawString(100, 460, "DETAIL SHEET — BODY ONLY")
    c.drawString(100, 448, "DATUM A FLATNESS 0.02")
    _datum(c, 250, 240, "A", "up")
    _datum(c, 100, 340, "B", "left")
    _datum(c, 400, 280, "C", "left")
    _balloon(c, 180, 380, "6")
    _balloon(c, 320, 380, "7")
    _balloon(c, 250, 400, "8")
    _balloon(c, 500, 440, "9")
    _notes(
        c,
        460,
        200,
        [
            "SHEET 2 DETAILS THE VALVE BODY.",
            "2X Ø12 BORES ARE CTQ; PIN GAGE OR CMM.",
            "POSITION AT MMC TO A|B|C.",
            "M6x1-6H INTERNAL THREADS: PLUG GAGE.",
            "SECTION A-A SHOWS SPOOL BORE WALL.",
        ],
    )


def make_valve_assembly(path: Path) -> None:
    c = pdf_canvas.Canvas(str(path), pagesize=landscape(letter))
    width, height = landscape(letter)
    _valve_sheet_1(c, width, height)
    c.showPage()
    _valve_sheet_2(c, width, height)
    c.showPage()
    c.save()


def generate_all(samples_dir: Path) -> None:
    samples_dir.mkdir(parents=True, exist_ok=True)
    make_manifold(samples_dir / "manifold_rev_a.pdf")
    make_spindle(samples_dir / "spindle_rev_b.pdf")
    make_valve_assembly(samples_dir / "valve_assy_rev_c.pdf")


if __name__ == "__main__":
    root = Path(__file__).resolve().parents[2]
    generate_all(root / "samples")
    print(f"Wrote shop prints to {root / 'samples'}")
