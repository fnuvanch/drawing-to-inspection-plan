# ANTIGRAVITY_DESIGN.md — QA-101 Drawing-to-Inspection-Plan Design Contract

> **Agent Instructions:** Load this file before building or modifying any page, drawer, table, form, SVG schematic, or kiosk view in `drawing-to-inspection-plan` (`QA-101`) so every change preserves the **FDE Suite 3-Zone Light-Mode SaaS** aesthetic and metrology workflow conventions. Keep tokens synchronized with [`DESIGN.md`](./DESIGN.md), [`frontend/src/index.css`](frontend/src/index.css), and [`frontend/src/lib/brand-theme.ts`](frontend/src/lib/brand-theme.ts).

---

## 1. Visual Tokens & Dynamic White-Label Theming

### Base Light-Mode SaaS Tokens (`frontend/src/index.css`)

| Role | CSS Variable | Hex Value | Tailwind Equivalent |
| :--- | :--- | :--- | :--- |
| App Canvas | `--bg-canvas` | `#F8F9FB` | `bg-[#F8F9FB]` |
| Card / Sidebar / Header | `--bg-surface` | `#FFFFFF` | `bg-white` |
| Subtle / Hover Surface | `--bg-surface-elevated` | `#F3F4F6` | `bg-slate-50` / `bg-slate-100` |
| Hairline Border | `--border-subtle` | `#E5E7EB` | `border-slate-200` (`1px solid`) |
| Strong Input Border | `--border-strong` | `#D1D5DB` | `border-slate-300` |
| Primary Ink | `--text-primary` | `#111827` | `text-slate-900` |
| Secondary Ink | `--text-secondary` | `#4B5563` | `text-slate-600` |
| Muted / Micro Ink | `--text-muted` | `#6B7280` | `text-slate-500` |

### Dynamic Customer Brand Variables (`frontend/src/lib/brand-theme.ts`)
Never hardcode customer brand hexes on primary CTAs, active nav indicators, selected master rows, segmented defect buttons, or chat bubbles. Always bind to CSS custom properties managed by `useBrandTheme()` (persisted in `localStorage` under `qa101:brand-preset`, synchronized via `qa101:brand-change`):

| Preset ID | Customer | Initials | Plant / System of Record | `--brand` | `--brand-hover` | `--brand-soft` | `--brand-border` | `--brand-text` |
| :--- | :--- | :---: | :--- | :--- | :--- | :--- | :--- | :--- |
| `current-tools` *(default)* | **Current Tools** | `CT` | Plant 04 · `Windchill + Epicor QMS` | `#D97706` | `#B45309` | `#FEF3C7` | `#FDE68A` | `#92400E` |
| `granite-flow` | **Granite Flow Controls** | `GF` | Plant 02 · `Windchill + JobBOSS QMS` | `#BE123C` | `#9F1239` | `#FFE4E6` | `#FECDD3` | `#9F1239` |
| `apex-precision` | **Apex Precision** | `AP` | Plant 07 · `Teamcenter + Epicor QMS` | `#1D4ED8` | `#1E40AF` | `#DBEAFE` | `#BFDBFE` | `#1E40AF` |

```tsx
import { useBrandTheme } from "../lib/brand-theme";
const { preset, presetId, setBrandPreset, presets } = useBrandTheme();

// Safe arbitrary fallback in Tailwind
className="bg-[var(--brand,#D97706)] hover:bg-[var(--brand-hover,#B45309)] text-white"
```

### Typography Classes (`frontend/src/index.css`)
- **`.font-display-serif`**: Source Serif 4 (`text-2xl sm:text-[28px] font-normal tracking-tight text-slate-900 font-display-serif`) on every desktop `<h1>`.
- **`.micro-label`**: `11px`, `font-weight: 600`, `uppercase`, `letter-spacing: 0.06em`, `#6B7280` — KPI headings, drawer section headers, table headers, and inline provenance tags.
- **`.font-mono-num`**: IBM Plex Mono with `font-variant-numeric: tabular-nums` — mandatory on balloon numbers, nominal dimensions, bilateral/unilateral tolerances, GD&T values, gage ranges, resolutions, uncertainties, confidence percentages, and counts.

### Zero-Dependency CSS Motion Contract (`frontend/src/index.css`)
Zero runtime animation packages (`framer-motion`, `lottie-web`, `animejs`, etc. are prohibited). Never use `transition-all`.

- **Physics Tokens on `:root`**:
  - `--ease-out-expo: cubic-bezier(0.16, 1, 0.3, 1)`
  - `--ease-spring: cubic-bezier(0.34, 1.56, 0.64, 1)`
  - `--dur-fast: 140ms` | `--dur-base: 220ms`

| Utility Class | Behavior | Where to Apply |
| :--- | :--- | :--- |
| `.t-press` | Targeted `140ms` transform/color transition + `scale(0.98)` press | Buttons, quick filter chips, sheet tabs, tenant preset cards, segmented defect pills |
| `.t-focus` | `:focus-visible` `2px solid var(--brand)` ring (`outline-offset: 2px`) | All interactive controls, links, selectable master table rows |
| `.t-panel-swap` | `200ms` fade + `4px` rise (`key={selectedId}`) | Zone C context drawers when switching drawing, characteristic, queue flag, or gage |
| `.t-drawer-in` | `220ms` fade + `-4px` slide-in | Active filter chips, inline edit panels, alerts, mobile slide-over nav, chat bubbles |
| `.t-backdrop-in` | `180ms` opacity fade | Mobile sidebar scrim (`Layout.tsx`) |
| `.t-score-pop` | `240ms` spring micro-scale (`1 → 1.06 → 1`) | Confidence acceptance morph (amber → emerald), staged counter updates, emerald Copy morph |
| `.t-flow-path` | `900ms` SVG `stroke-dashoffset` draw-in | Extraction-to-control-plan pipeline schematic (`PipelineSchematic.tsx`) |

- **Reduced-Motion Guard:** `@media (prefers-reduced-motion: reduce)` disables all `.t-*` animations and `.t-press` scale transforms.

---

## 2. 3-Zone Master-Detail Blueprint

- **Zone A (`Layout.tsx`)**: Fixed `240px` pure white left sidebar (`border-r border-slate-200`) on `lg+`:
  - Top: Brand monogram (`var(--brand)`), tenant wordmark, live White-Label Tenant `<select>` switcher.
  - Primary Nav: `2.5px` left `var(--brand)` indicator + soft brand fill (`bg-[var(--brand-soft)]/70 text-[var(--brand-text)]`) when active (`aria-current="page"`).
  - Bottom: Pinned **System of Record** card (`Windchill + Epicor QMS` / tenant PLM+QMS, live drawing/characteristic/gage counts, vision mode, last sync timestamp) + User Profile chip.
- **Zone B (Main Workspace)**: `min-w-0 flex-1 space-y-5`:
  - Editorial serif `<PageHeader />` + live status subtitle + single primary `var(--brand)` CTA.
  - **4-Card Equal-Height KPI Strip** (`KpiStrip`).
  - **`Edit this view in plain English`** natural-language filter bar (`PlainEnglishBar`) with quick metrology pills & removable filter chips.
  - **Inline SVG Pipeline Schematic** (`PipelineSchematic.tsx`) with `.t-flow-path` connectors + EvilCharts-style hatch/gradient SVG rule bar chart on Shop Desk (`/`).
  - **Selectable Master Table**: Selected row uses `border-l-[3px] border-l-[var(--brand,#D97706)] bg-[var(--brand-soft,#FEF3C7)]/40` and `aria-selected`.
- **Zone C (Right-Hand Context & Action Drawer)**: `w-full shrink-0 space-y-4 xl:sticky xl:top-6 xl:w-[360px]` (or `xl:w-[380px]` on Drawing Detail, Review Queue, and Control Plan):
  - Modular stacked flat white cards (no nested cards-in-cards).
  - Uncropped `object-contain` drawing sheet previews inside `bg-slate-50` wells.
  - Inline provenance badges (`FROM BALLOONED DWG`, `AS9102 / AIAG PPAP`, `FROM GAGE CRIB`, `18-RULE ENGINE`).
  - **Confidence-Flagged Extraction** (`% confidence · review` amber pill → one-click `Accept` / `Edit` → emerald `verified` pill with `.t-score-pop`).
  - Soft emerald / soft amber **AI Inspection Gauge Recommendation Callout**.
  - **Staged Write-Back (HITL)** confirmation controls (`Confirm updates`, `Approve Control Plan`, `Export FAIR`).

---

## 3. Semantic Status Pills (`StatusBadge.tsx`)

| State | Tailwind Recipe |
| :--- | :--- |
| **Approved / Auto-approved / Available / Pass** | `border-emerald-200 bg-emerald-50 text-emerald-800` |
| **Caution / Warn / Processed / Review Flag** | `border-amber-200 bg-amber-50 text-amber-800` |
| **Pending Review / In Review / Staged HITL** | `border-indigo-200 bg-indigo-50 text-indigo-800` |
| **Rejected / Fail / Cal Overdue** | `border-rose-200 bg-rose-50 text-rose-800` |
| **CTQ / Critical Characteristic** | `border-[var(--brand-border)] bg-[var(--brand-soft)] text-[var(--brand-text)]` |

---

## 4. Anti-Slop Redlines

| Do | Don't |
| :--- | :--- |
| Keep `#F8F9FB` canvas, `#FFFFFF` cards, and `1px solid #E5E7EB` hairlines. | Never introduce dark-mode remnants, purple gradients, or glow shadows. |
| Render all engineering prints and sheet thumbnails with `object-contain` inside `bg-slate-50`. | Never use `object-cover` on engineering drawings (crops tolerance callouts & title blocks). |
| Flatten drawer metadata using `<MetaGrid />` hairline grids (`border-t border-slate-100`). | Never nest rounded bordered cards inside rounded bordered cards. |
| Keep one primary `var(--brand)` CTA per page/drawer; stage all write-backs behind human confirmation. | Never auto-release Control Plans or commit review approvals without explicit confirmation. |
| Dispatch `window.dispatchEvent(new CustomEvent("qa101:refresh"))` after upload, process, review, or release mutations. | Never leave stale sidebar drawing/flag/gage counts after mutations. |
| Use `.t-press`, `.t-focus`, and targeted CSS transitions with reduced-motion guards. | Never write `transition-all` or install runtime animation libraries. |
