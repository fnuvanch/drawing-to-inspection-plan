# DESIGN.md — QA-101 Drawing-to-Inspection-Plan Visual System

This document defines the product design language for **QA-101 (Drawing-to-Inspection-Plan)**, aligned with the FDE Suite light-mode SaaS design system. For agent implementation contracts and Tailwind recipes, see [`ANTIGRAVITY_DESIGN.md`](./ANTIGRAVITY_DESIGN.md).

## Aesthetic Principles

1. **Precision Metrology Clarity**: Light `#F8F9FB` workspace canvas with crisp `#FFFFFF` cards and `1px solid #E5E7EB` hairline borders keeps engineering prints, GD&T tolerances, and calibration statuses legible at high information density.
2. **Editorial + Tabular Typography**:
   - **Display (`<h1>`)**: Source Serif 4 (`font-display-serif`, regular weight) for calm authority.
   - **Body & UI**: IBM Plex Sans for clean scanability across tables and drawers.
   - **Measurements & IDs**: IBM Plex Mono with tabular numerals (`font-mono-num`) so nominals, tolerances, balloon indices, and confidence percentages align vertically.
3. **White-Label Multi-Tenant Ready**: Customer branding binds strictly to CSS variables (`--brand`, `--brand-hover`, `--brand-soft`, `--brand-border`, `--brand-text`) supporting live switching between **Current Tools** (Amber `#D97706`), **Granite Flow Controls** (Crimson `#BE123C`), and **Apex Precision** (Cobalt `#1D4ED8`).
4. **Human-in-the-Loop Safety**: Every extraction uncertainty carries a visible confidence pill (`% confidence · review`) with one-click `Accept` / `Edit`, every review queue decision stages until `Confirm updates`, and AS9102 FAIR / Excel ICP exports remain locked until all 18 shop rules clear and `Approve Control Plan` is signed off.
5. **Uncropped Engineering Evidence**: Multi-sheet PDFs, PNG prints, thumbnails, and floor photos always render with `object-contain` inside neutral `bg-slate-50` frames so dimension callouts and datum frames are never clipped.

## Surface Map

| Route | Layout | Primary Role |
| :--- | :--- | :--- |
| `/` | 3-Zone Master-Detail | Shop desk: KPIs, Plain-English view filter, extraction pipeline schematic, flags-by-rule SVG chart, drawing register, and right-hand print preview & advisory drawer |
| `/upload` | 3-Zone (Upload + Samples Drawer) | Multi-sheet PDF/PNG rasterizer with bundled NIST & shop sample prints |
| `/drawings/:id` | 3-Zone Master-Detail | Uncropped sheet viewer, ballooned characteristics table, and right-hand confidence-flagged extraction & AI gauge recommendation drawer |
| `/review` | 3-Zone Master-Detail | Flagged characteristics queue with staged HITL approve/reject/gage-override drawer and batch `Confirm updates` |
| `/plans` & `/plans/:id` | 3-Zone Master-Detail | Inspection Control Plan matrix with right-hand AS9102 / AIAG PPAP release gate, `Approve Control Plan`, and FAIR PDF / Excel export |
| `/gages` | 3-Zone Master-Detail | Gage crib register with right-hand 10:1 capability readout, calibration status, and admin CSV import |
| `/settings` | 3-Zone (Presets + Token Readout) | Live customer tenant preset cards and zero-login shop-floor kiosk launchers |
| `/floor` (`/inspect`) | Zero-Login Mobile Kiosk | Single-column `390px`-safe incoming inspection form tied to released control plans |
| `/ask` | Zero-Login Mobile Thread | SMS-style shop-floor lookup thread for CTQs, gages, and calibration status |
