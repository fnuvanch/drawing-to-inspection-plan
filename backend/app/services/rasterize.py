"""Rasterize uploaded drawings to PNG page previews for UI and live vision."""

from __future__ import annotations

from pathlib import Path

import pypdfium2 as pdfium
from PIL import Image


RASTER_SCALE = 2.0
IMAGE_SUFFIXES = {".png", ".jpg", ".jpeg", ".webp"}


def preview_dir_for(upload_dir: Path, drawing_id: int) -> Path:
    return upload_dir / "previews" / str(drawing_id)


def rasterize_drawing(source: Path, dest_dir: Path, scale: float = RASTER_SCALE) -> list[Path]:
    """Write one PNG per page. Returns absolute preview paths in page order."""
    dest_dir.mkdir(parents=True, exist_ok=True)
    suffix = source.suffix.lower()
    if suffix == ".pdf":
        return _rasterize_pdf(source, dest_dir, scale)
    if suffix in IMAGE_SUFFIXES:
        return [_rasterize_image(source, dest_dir)]
    raise RuntimeError(f"Cannot rasterize unsupported file type: {suffix or 'unknown'}")


def _rasterize_pdf(source: Path, dest_dir: Path, scale: float) -> list[Path]:
    document = pdfium.PdfDocument(str(source))
    try:
        page_count = len(document)
        if page_count < 1:
            raise RuntimeError("PDF contains no pages.")
        paths: list[Path] = []
        for index in range(page_count):
            page = document[index]
            bitmap = page.render(scale=scale)
            image = bitmap.to_pil()
            if image.mode not in {"RGB", "L"}:
                image = image.convert("RGB")
            path = dest_dir / f"page_{index + 1}.png"
            image.save(path, "PNG")
            paths.append(path)
        return paths
    finally:
        document.close()


def _rasterize_image(source: Path, dest_dir: Path) -> Path:
    path = dest_dir / "page_1.png"
    with Image.open(source) as image:
        converted = image.convert("RGB")
        converted.save(path, "PNG")
    return path


def existing_previews(dest_dir: Path) -> list[Path]:
    if not dest_dir.exists():
        return []
    pages = sorted(dest_dir.glob("page_*.png"), key=lambda item: _page_number(item.name))
    return [path for path in pages if path.is_file()]


def _page_number(name: str) -> int:
    stem = Path(name).stem
    try:
        return int(stem.split("_", 1)[1])
    except (IndexError, ValueError):
        return 0
