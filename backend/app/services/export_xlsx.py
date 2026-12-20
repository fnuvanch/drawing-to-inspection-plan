"""Formatted Inspection Control Plan Excel export."""

from __future__ import annotations

from datetime import date
from io import BytesIO

from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.worksheet import Worksheet

from app.config import get_settings
from app.models import ControlPlanItem, Drawing


HEADERS = [
    "Item #",
    "Sheet",
    "Characteristic",
    "Nominal",
    "Tolerance",
    "GD&T",
    "MMC/LMC",
    "CTQ",
    "Method / Gage",
    "Sample size",
    "Frequency",
    "Reaction plan",
    "Review status",
]


def _status_label(status: str) -> str:
    mapping = {
        "auto_approved": "Auto-approved",
        "approved": "Approved",
        "pending_review": "Pending review",
        "rejected": "Rejected",
    }
    return mapping.get(status, status)


def build_workbook(drawing: Drawing, items: list[ControlPlanItem]) -> bytes:
    settings = get_settings()
    wb = Workbook()
    ws: Worksheet = wb.active
    ws.title = "Inspection Control Plan"

    title_font = Font(name="Calibri", size=16, bold=True, color="FFFFFF")
    header_font = Font(name="Calibri", size=10, bold=True, color="FFFFFF")
    label_font = Font(name="Calibri", size=10, bold=True, color="1F2933")
    body_font = Font(name="Calibri", size=10, color="1F2933")
    navy = PatternFill("solid", fgColor="1B3A4B")
    teal = PatternFill("solid", fgColor="0F6C6C")
    ctq_fill = PatternFill("solid", fgColor="FDE8C8")
    pending_fill = PatternFill("solid", fgColor="F8D0D0")
    zebra = PatternFill("solid", fgColor="F4F7F8")
    thin = Border(
        left=Side(style="thin", color="C5CED6"),
        right=Side(style="thin", color="C5CED6"),
        top=Side(style="thin", color="C5CED6"),
        bottom=Side(style="thin", color="C5CED6"),
    )

    ws.merge_cells("A1:M1")
    ws["A1"] = "INSPECTION CONTROL PLAN"
    ws["A1"].font = title_font
    ws["A1"].fill = navy
    ws["A1"].alignment = Alignment(horizontal="left", vertical="center")
    ws.row_dimensions[1].height = 28

    meta = [
        ("Part number", drawing.part_number or "—"),
        ("Drawing rev", drawing.drawing_rev or "—"),
        ("Title", drawing.title or drawing.original_filename),
        ("Units", drawing.units or "—"),
        ("Date", date.today().isoformat()),
        ("Prepared by", settings.prepared_by),
        ("Source drawing", drawing.original_filename),
        ("Vision mode", drawing.vision_mode_used or "mock"),
    ]
    for idx, (label, value) in enumerate(meta):
        row = 3 + idx
        ws.cell(row, 1, label).font = label_font
        ws.merge_cells(start_row=row, start_column=2, end_row=row, end_column=4)
        ws.cell(row, 2, value).font = body_font

    header_row = 12
    for col, header in enumerate(HEADERS, start=1):
        cell = ws.cell(header_row, col, header)
        cell.font = header_font
        cell.fill = teal
        cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        cell.border = thin
    ws.row_dimensions[header_row].height = 22
    ws.freeze_panes = "A13"
    ws.auto_filter.ref = f"A{header_row}:M{header_row + max(len(items), 1)}"

    export_items = [item for item in items if item.review_status in {"auto_approved", "approved"}]
    for offset, item in enumerate(export_items):
        row = header_row + 1 + offset
        nominal = "—" if item.nominal is None else f"{item.nominal:g} {item.unit}"
        values = [
            item.item_number,
            item.sheet or "—",
            item.characteristic + (" (REF)" if item.is_reference else ""),
            nominal,
            item.tolerance_display,
            item.gdnt_display,
            item.material_condition or "",
            "CTQ" if item.is_ctq else "",
            item.method_gage,
            item.sample_size,
            item.sample_frequency,
            item.reaction_plan,
            _status_label(item.review_status),
        ]
        for col, value in enumerate(values, start=1):
            cell = ws.cell(row, col, value)
            cell.font = body_font
            cell.border = thin
            cell.alignment = Alignment(vertical="center", wrap_text=True)
            if item.is_ctq:
                cell.fill = ctq_fill
            elif item.review_status == "pending_review":
                cell.fill = pending_fill
            elif offset % 2 == 1:
                cell.fill = zebra
        ws.row_dimensions[row].height = 32

    widths = [10, 10, 36, 16, 18, 24, 12, 10, 36, 18, 16, 42, 16]
    for idx, width in enumerate(widths, start=1):
        ws.column_dimensions[get_column_letter(idx)].width = width

    ws.page_setup.orientation = "landscape"
    ws.page_setup.fitToPage = True
    ws.page_setup.fitToWidth = 1
    ws.page_setup.fitToHeight = 0
    ws.oddFooter.left.text = f"{drawing.part_number or ''} Rev {drawing.drawing_rev or ''}"
    ws.oddFooter.right.text = "Page &P of &N"
    ws.print_title_rows = "1:12"
    ws.sheet_properties.pageSetUpPr.fitToPage = True

    buffer = BytesIO()
    wb.save(buffer)
    return buffer.getvalue()
