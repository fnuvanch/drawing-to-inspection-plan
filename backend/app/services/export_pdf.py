"""Formatted Inspection Control Plan PDF export."""

from __future__ import annotations

from datetime import date
from io import BytesIO

from reportlab.lib import colors
from reportlab.lib.enums import TA_LEFT
from reportlab.lib.pagesizes import letter, landscape
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.platypus import (
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

from app.config import get_settings
from app.models import ControlPlanItem, Drawing


NAVY = colors.HexColor("#1B3A4B")
TEAL = colors.HexColor("#0F6C6C")
CTQ = colors.HexColor("#FDE8C8")
ZEBRA = colors.HexColor("#F4F7F8")
GRID = colors.HexColor("#C5CED6")


def _status_label(status: str) -> str:
    mapping = {
        "auto_approved": "Auto-approved",
        "approved": "Approved",
        "pending_review": "Pending review",
        "rejected": "Rejected",
    }
    return mapping.get(status, status)


def _footer(canvas, doc) -> None:  # type: ignore[no-untyped-def]
    canvas.saveState()
    canvas.setFillColor(NAVY)
    canvas.rect(0, 0, landscape(letter)[0], 28, fill=1, stroke=0)
    canvas.setFillColor(colors.white)
    canvas.setFont("Times-Bold", 8)
    canvas.drawString(36, 12, "QA-101 Inspection Control Plan")
    canvas.drawRightString(landscape(letter)[0] - 36, 12, f"Page {doc.page}")
    canvas.restoreState()


def build_pdf(drawing: Drawing, items: list[ControlPlanItem]) -> bytes:
    settings = get_settings()
    buffer = BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=landscape(letter),
        leftMargin=0.45 * inch,
        rightMargin=0.45 * inch,
        topMargin=0.5 * inch,
        bottomMargin=0.5 * inch,
        title=f"Inspection Control Plan {drawing.part_number or drawing.id}",
    )
    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "ICPTitle",
        parent=styles["Heading1"],
        fontName="Times-Bold",
        fontSize=16,
        textColor=NAVY,
        spaceAfter=6,
        alignment=TA_LEFT,
    )
    meta_style = ParagraphStyle(
        "ICPMeta",
        parent=styles["Normal"],
        fontName="Times-Roman",
        fontSize=9,
        leading=12,
        textColor=colors.HexColor("#1F2933"),
    )
    cell_style = ParagraphStyle(
        "ICPCell",
        parent=styles["Normal"],
        fontName="Times-Roman",
        fontSize=7.5,
        leading=9.5,
        textColor=colors.HexColor("#1F2933"),
    )
    header_style = ParagraphStyle(
        "ICPHead",
        parent=styles["Normal"],
        fontName="Times-Bold",
        fontSize=7.5,
        leading=9.5,
        textColor=colors.white,
    )

    story = [
        Paragraph("INSPECTION CONTROL PLAN", title_style),
        Paragraph(
            (
                f"<b>Part number:</b> {drawing.part_number or '—'} &nbsp;&nbsp; "
                f"<b>Drawing rev:</b> {drawing.drawing_rev or '—'} &nbsp;&nbsp; "
                f"<b>Date:</b> {date.today().isoformat()} &nbsp;&nbsp; "
                f"<b>Prepared by:</b> {settings.prepared_by}<br/>"
                f"<b>Title:</b> {drawing.title or drawing.original_filename} &nbsp;&nbsp; "
                f"<b>Units:</b> {drawing.units or '—'} &nbsp;&nbsp; "
                f"<b>Source:</b> {drawing.original_filename}"
            ),
            meta_style,
        ),
        Spacer(1, 10),
    ]

    headers = [
        "Item",
        "Sheet",
        "Characteristic",
        "Nominal",
        "Tolerance",
        "GD&T",
        "CTQ",
        "Method / Gage",
        "Sample / Freq",
        "Status",
    ]
    data = [[Paragraph(h, header_style) for h in headers]]
    export_items = [item for item in items if item.review_status in {"auto_approved", "approved"}]
    ctq_rows: list[int] = []
    for idx, item in enumerate(export_items, start=1):
        nominal = "—" if item.nominal is None else f"{item.nominal:g} {item.unit}"
        data.append(
            [
                Paragraph(str(item.item_number), cell_style),
                Paragraph(str(item.sheet or "—"), cell_style),
                Paragraph(item.characteristic + (" (REF)" if item.is_reference else ""), cell_style),
                Paragraph(nominal, cell_style),
                Paragraph(item.tolerance_display, cell_style),
                Paragraph(
                    item.gdnt_display + (f" {item.material_condition}" if item.material_condition else ""),
                    cell_style,
                ),
                Paragraph("CTQ" if item.is_ctq else "—", cell_style),
                Paragraph(item.method_gage, cell_style),
                Paragraph(f"{item.sample_size}<br/>{item.sample_frequency}", cell_style),
                Paragraph(_status_label(item.review_status), cell_style),
            ]
        )
        if item.is_ctq:
            ctq_rows.append(idx)

    col_widths = [
        0.4 * inch,
        0.45 * inch,
        1.7 * inch,
        0.85 * inch,
        0.9 * inch,
        1.2 * inch,
        0.45 * inch,
        1.55 * inch,
        0.95 * inch,
        0.85 * inch,
    ]
    table = Table(data, colWidths=col_widths, repeatRows=1)
    commands = [
        ("BACKGROUND", (0, 0), (-1, 0), TEAL),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("FONTNAME", (0, 0), (-1, 0), "Times-Bold"),
        ("ALIGN", (0, 0), (-1, 0), "CENTER"),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("GRID", (0, 0), (-1, -1), 0.4, GRID),
        ("LEFTPADDING", (0, 0), (-1, -1), 4),
        ("RIGHTPADDING", (0, 0), (-1, -1), 4),
        ("TOPPADDING", (0, 0), (-1, -1), 4),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
        ("BACKGROUND", (0, 1), (-1, -1), colors.white),
    ]
    for row in range(1, len(data)):
        if row in ctq_rows:
            commands.append(("BACKGROUND", (0, row), (-1, row), CTQ))
        elif row % 2 == 0:
            commands.append(("BACKGROUND", (0, row), (-1, row), ZEBRA))
    table.setStyle(TableStyle(commands))
    story.append(table)
    doc.build(story, onFirstPage=_footer, onLaterPages=_footer)
    return buffer.getvalue()
