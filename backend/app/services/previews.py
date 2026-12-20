"""Persist and resolve drawing page previews."""

from __future__ import annotations

from pathlib import Path

from app.config import get_settings
from app.models import Drawing
from app.services.rasterize import existing_previews, preview_dir_for, rasterize_drawing


def ensure_previews(drawing: Drawing) -> list[Path]:
    settings = get_settings()
    dest = preview_dir_for(settings.upload_dir, drawing.id)
    current = existing_previews(dest)
    source = Path(drawing.stored_path)
    if current and drawing.page_count == len(current) and drawing.preview_paths:
        return current
    paths = rasterize_drawing(source, dest)
    drawing.page_count = len(paths)
    drawing.preview_paths = [str(path) for path in paths]
    return paths


def preview_file(drawing: Drawing, page: int) -> Path:
    paths = ensure_previews(drawing)
    if page < 1 or page > len(paths):
        raise FileNotFoundError(f"Preview page {page} is not available.")
    return paths[page - 1]
