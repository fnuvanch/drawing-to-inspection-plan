<p align="center">
  <img src="docs/screenshots/review-queue.png" alt="Inspection Plan review queue: NIST CTC-02 register diameter flagged for missing tolerance, with sheet preview, gage match, and approve or reject" />
</p>

<h1 align="center">Drawing to Inspection Plan</h1>

<p align="center">
  <strong>From shop print to released inspection control plan</strong><br />
  Upload a shop print. Match the gage crib. Clear the flags. Export Excel and PDF.
</p>

<p align="center">
  FastAPI · React · TypeScript · SQLite or Postgres · mock or live vision
</p>

<p align="center">
  <a href="#demo">Demo login</a> ·
  <a href="#run-locally">Run locally</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="#rules-catalog">Shop rules</a> ·
  <a href="#api-overview">API</a>
</p>

A manufacturing quality pilot that turns an engineering drawing into a released **Inspection Control Plan**. Quality engineers upload the print, extract characteristics, match shop gages, run named inspection rules, clear the review queue, then export.

This repository is a Forward Deployed Engineering portfolio piece: production-minded defaults, domain rules a shop can argue with, demoable sample data, and a documented path from drawing to released plan.

## The shop problem

Quality engineers still balloon drawings by hand, pick gages from tribal knowledge, and rebuild control plans in spreadsheets. Missed MMC bonus, treating a reference dimension as accept/reject, using a plug gage on an external thread, or applying a micrometer 10:1 rule to a 15° angle all create escape risk. Inspection Plan encodes those shop decisions so review time is spent on the flags, not on reconstructing the print.

## Product

<p align="center">
  <img src="docs/screenshots/login.png" alt="Acme Motion Systems Inspection Plan sign-in with quality engineer and gage admin demo accounts" width="49%" />
  <img src="docs/screenshots/dashboard.png" alt="Shop desk with KPI strip, flags by rule, and drawing queue" width="49%" />
</p>

<p align="center">
  <img src="docs/screenshots/manifold-preview.png" alt="Manifold housing print MFD-5520 with MMC position, datums, and pin-gage holes" width="49%" />
  <img src="docs/screenshots/control-plan.png" alt="Inspection control plan staged until Confirm release, then Excel and PDF export" width="49%" />
</p>

<p align="center">
  <img src="docs/screenshots/floor-inspect.png" alt="Zero-login incoming inspection form tied to a released control plan" width="49%" />
  <img src="docs/screenshots/ask-the-plan.png" alt="In-app ask-the-plan chat for CTQ and gage lookup" width="49%" />
</p>

| Surface | What a reviewer sees |
| --- | --- |
| Sign-in | Quality engineer and gage admin demo roles, plus kiosk links |
| Shop desk | KPI strip, flags by rule, drawing queue, plain-English view filter |
| Drawing detail | Rasterized sheets, confidence-flagged extraction, gage match drawer |
| Review queue | Master list with right evidence drawer; Approve stages until Confirm updates |
| Control plan | ICP table; Excel/PDF stay blocked until flags clear and Confirm release |
| Gage inventory | Range, resolution, uncertainty, calibration status; admin CSV import and reseed |
| Floor inspect | Zero-login incoming inspection against a released plan |
| Ask the plan | Persistent shop-floor messaging lookup for CTQs, gages, plan status, and cal-overdue tools |
| Settings | Copper or teal customer accent |

### Drawing previews

<p align="center">
  <img src="docs/screenshots/ctc02-sheet2.png" alt="NIST CTC-02 sheet 2 isometric preview" width="49%" />
  <img src="docs/screenshots/spindle-preview.png" alt="Spindle shaft print with external thread, 15 degree angle, and reference diameter" width="49%" />
</p>

<p align="center">
  <img src="docs/screenshots/valve-sheet2.png" alt="Two-sheet valve assembly detail print" width="49%" />
  <img src="docs/screenshots/gage-inventory.png" alt="Admin gage inventory with CSV import and catalog reseed" width="49%" />
</p>

NIST CTC-02 sheet 2 · spindle shaft with ring-gage thread and sine-bar angle · valve assembly detail · gage crib

## Customer workflow

1. Sign in as a quality engineer or gage admin.
2. Upload a PDF or PNG drawing. PDFs are rasterized to per-sheet PNG previews.
3. Extract structured characteristics (nominal, tolerance, GD&T, MMC/LMC/RFS, sheet, CTQ, confidence).
4. Match each characteristic to shop gages, including thread plug vs ring and angle methods.
5. Run 18 named shop rules and queue only flagged items for human review.
6. Export a formatted Inspection Control Plan after every flag is resolved.

## Architecture

```mermaid
flowchart LR
  A[Login] --> B[Upload PDF/PNG]
  B --> C[Rasterize all sheets to PNG]
  C --> D{VISION_MODE}
  D -->|mock default| E[Sample JSON or heuristic extractor]
  D -->|live + API key| F[Vision LLM on page images]
  F -->|failure| E
  E --> G[Extraction JSON]
  F --> G
  G --> H[Gage matcher]
  I[(Shop Gage Inventory)] --> H
  H --> J[Rules engine]
  J --> K{Flags?}
  K -->|no flags| L[Auto-approved plan items]
  K -->|flags| M[Review queue]
  M -->|approve / reject / override gage| L
  L --> N[Excel + PDF export]
```

`login → upload → rasterize → vision/mock → extraction JSON → gage match → rules engine → review queue → export`

```
drawing-to-inspection-plan/
  README.md
  .env.example
  docker-compose.yml
  data/sample_drawings/     # extraction JSON sidecars
  samples/                  # mock PNG/PDF drawings and gage CSV
  docs/screenshots/         # UI captures used on this page
  backend/
    app/                    # FastAPI application
    scripts/seed_gages.py
    scripts/generate_samples.py
    scripts/generate_shop_prints.py
    tests/
    requirements.txt
  frontend/                 # React + TypeScript + Vite + Tailwind
```

## Demo

These passwords are for the local portfolio demo only. They are not production secrets.

| Username | Password | Role | Can do |
| --- | --- | --- | --- |
| `qe` | `qe-demo` | `quality_engineer` | Upload, process, review, export |
| `admin` | `admin-demo` | `admin` | Everything a QE can do, plus CSV import, reseed, and user create |

Unauthenticated callers can read `/api/health` and the `/api/floor/*` kiosk routes. Other APIs require a Bearer token. Mutating review and upload routes require `quality_engineer` or `admin`. Gage import and reseed require `admin`.

### Sample walkthrough

1. Start backend and frontend. Sign in as `qe` / `qe-demo`.
2. Open **Upload Drawing**. Download `manifold_rev_a.pdf` (MMC, datums, pin-gage holes) or `nist_ctc_02.pdf` (3-sheet NIST print).
3. Click **Upload and process**. Confirm sheet previews on the drawing detail page.
4. Open **Review Queue**. Stage Approve, Reject, or a gage override, then click **Confirm updates**. Nothing writes back until that sign-off.
5. Open **Control Plan**. After the queue is clear, click **Confirm release**. The sign-off is stored, so a reload stays released. Then export Excel and PDF. Sheet numbers appear on the plan and in the export.
6. Sign in as `admin` / `admin-demo` to import `samples/gage_inventory.csv` or reseed the catalog on an existing database.
7. Open `/floor` without signing in to submit an incoming inspection, or `/ask` to look up CTQs and gages.

Other samples:

- `samples/bracket_rev_c.png` → inch bracket with mixed flags
- `samples/shaft_rev_a.pdf` → metric shaft (`SFT-2190` Rev A)
- `samples/housing_rev_b.png` → housing with missing datums, mixed units, and an oversize span
- `samples/flange_rev_a.png` → metric flange (`FLG-3308`) with pilot bore, bolt circle, and M8 internal thread
- `samples/cover_plate_rev_b.pdf` → inch cover (`CVR-1180`) with 1/4-20 holes and a missing thickness tolerance
- `samples/spindle_rev_b.pdf` → external thread (ring gage), 15° sine-bar angle, reference diameter
- `samples/valve_assy_rev_c.pdf` → two-sheet assembly/detail with internal M6 plug-gage threads
- `samples/nist_ctc_01.pdf`, `nist_ctc_02.pdf`, `nist_ctc_03.pdf` → NIST MBE PMI public-domain test drawings. JSON sidecars are curated demo subsets of visible callouts; see [`samples/SOURCES.md`](samples/SOURCES.md).

## Run locally

### Backend

```bash
cd backend
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
python scripts/generate_samples.py
python scripts/seed_gages.py
uvicorn app.main:app --reload --port 8000
```

Startup creates tables, migrates new columns on existing SQLite files, seeds demo users, seeds gages if inventory is empty, and inserts any catalog gages the current DB is missing.

### Frontend

```bash
cd frontend
npm install
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). Vite proxies `/api` to FastAPI on port 8000.

### Optional Docker

```bash
docker compose up --build
# Postgres profile:
# DATABASE_URL=postgresql+psycopg2://qa101:qa101@postgres:5432/qa101 docker compose --profile postgres up
```

## Environment variables

| Variable | Default | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | SQLite file under `backend/data/qa101.db` | Use Postgres by setting a SQLAlchemy URL |
| `VISION_MODE` | `mock` | `mock` or `live` |
| `OPENAI_API_KEY` | empty | Required for live vision |
| `OPENAI_VISION_MODEL` | `gpt-4o` | Vision model name |
| `CORS_ORIGINS` | Vite localhost origins | Comma-separated browser origins |
| `PREPARED_BY` | `Quality Engineering` | Export header |
| `JWT_SECRET` | `qa101-demo-local-only-not-for-production` | Demo-only local default; set a real secret if you deploy |
| `JWT_EXPIRE_MINUTES` | `720` | Session lifetime |

Copy `.env.example` to `.env` if you want local overrides. Do not commit secrets.

## Mock vs live vision

- **Rasterize first:** Every upload stores PNG previews for each sheet. CTC-02 is 3 pages; `valve_assy_rev_c.pdf` is 2 pages.
- **Mock (default):** If the uploaded filename or file hash matches a bundled sample, the corresponding JSON in `data/sample_drawings/` is used. Unknown files run a heuristic extractor that still returns structured JSON with several low-confidence fields so the review queue is populated.
- **Live:** Set `VISION_MODE=live` and `OPENAI_API_KEY`. The backend sends **all page images** to the vision model and validates the JSON. If the key is missing or the call fails, the pipeline falls back to mock and records `vision_fallback` plus a reason. Live mode no longer depends on a sibling PNG next to the PDF.

Extraction JSON is always persisted on the drawing record.

## API overview

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| GET | `/api/health` | public | Service, vision mode, drawing/gage counts, cal-overdue count |
| GET | `/api/floor/plans` | public | Released (or available) control plans for the kiosk |
| POST | `/api/floor/inspections` | public | Store a floor inspection result |
| POST | `/api/floor/ask` | public | Persist and answer an in-app plan/gage lookup |
| GET | `/api/floor/ask/{thread_id}` | public | Reload a persisted ask-the-plan thread |
| POST | `/api/floor/sms` | public | SMS-ready inbound webhook `{from, body}`; a provider such as Twilio can point here later |
| POST | `/api/floor/photos` | public | Upload a JPEG/PNG/WebP floor photo |
| GET | `/api/floor/photos/{id}` | public | Serve a stored floor photo |
| POST | `/api/views/interpret` | user | Interpret a plain-English view locally or with an LLM when `OPENAI_API_KEY` is set |
| POST | `/api/control-plans/{drawing_id}/release` | QE/admin | Persist Confirm release sign-off |
| PATCH | `/api/drawings/{id}/features/{feature_id}` | QE/admin | Accept or edit an extracted characteristic |
| POST | `/api/auth/login` | public | Issue JWT |
| GET | `/api/auth/me` | user | Current user |
| GET | `/api/rules` | user | Rule catalog |
| POST | `/api/drawings/upload` | QE/admin | Upload PDF/PNG and rasterize sheets |
| GET | `/api/drawings` | user | List drawings |
| GET | `/api/drawings/{id}` | user | Drawing detail + features |
| GET | `/api/drawings/{id}/previews/{page}` | user | Sheet PNG preview |
| GET | `/api/drawings/{id}/extraction` | user | Persisted extraction JSON |
| POST | `/api/drawings/{id}/process` | QE/admin | Extract if needed, match, run rules, build plan |
| GET | `/api/gages` | user | Inventory (`gage_type`, `status` filters) |
| POST | `/api/gages/import` | admin | CSV import; `replace=true` rebuilds inventory |
| POST | `/api/gages/reseed` | admin | Replace inventory with the catalog seed |
| GET | `/api/review-queue` | user | Flagged items awaiting approval |
| POST | `/api/review/{item_id}/approve` | QE/admin | Approve, optional comment and gage override |
| POST | `/api/review/{item_id}/reject` | QE/admin | Reject with optional comment |
| GET | `/api/control-plans/{drawing_id}` | user | Full plan |
| GET | `/api/control-plans/{drawing_id}/export.xlsx` | user | Excel export (blocked until flags resolved) |
| GET | `/api/control-plans/{drawing_id}/export.pdf` | user | PDF export (blocked until flags resolved) |

Interactive docs: [http://localhost:8000/docs](http://localhost:8000/docs)

## Gage matching

The matcher ranks inventory gages for each characteristic:

- **Tight tolerances** (`±0.0005 in` / `±0.013 mm` or tighter) and **GD&T position/profile** prefer a CMM.
- **Medium linear dimensions** prefer micrometers, then height gages or calipers, based on resolution.
- **Hole diameters** with a small tolerance band prefer pin gages (CMM or bore gage are acceptable alternates).
- **Internal threads** prefer a **thread plug**; **external threads** prefer a **thread ring**.
- **Angles** prefer a sine bar, CMM, or protractor. Linear micrometers and calipers do not cover degree callouts.
- **Reference dimensions** still get an informational method, typically a caliper or CMM.
- The gage **range must cover the nominal**. Linear units convert between inches and millimetres. Degrees are not converted as lengths.
- **10:1 rule:** gage resolution **and** uncertainty must be ≤ 10% of the total tolerance band, except for reference dimensions.
- Available, in-calibration gages score higher than `cal_overdue` tools.

CSV columns: `gage_id,name,gage_type,units,range_min,range_max,resolution,uncertainty,calibration_due,location,status,notes`. Rows are rejected for missing fields, non-numeric ranges, `range_min > range_max`, non-positive resolution, or duplicate `gage_id`.

## Rules catalog

| Rule ID | What it checks |
| --- | --- |
| `LOW_CONFIDENCE_EXTRACTION` | Confidence `< 0.75` → review |
| `MISSING_TOLERANCE` | Dimension without size tolerance or GD&T zone; reference dims are exempt |
| `CTQ_REQUIRES_CAPABLE_GAGE` | CTQ needs an available gage that passes 10:1 |
| `GAGE_RANGE_COVERAGE` | Selected gage min/max covers the nominal; angles need an angle method |
| `TEN_TO_ONE_RULE` | Resolution and uncertainty ≤ 10% of tolerance band; skipped for reference dims |
| `GDNT_POSITION_NEEDS_CMM` | True position / profile should use a CMM |
| `PIN_GAGE_FOR_HOLES` | Tight holes should use pin gage, bore gage, or CMM |
| `DATUM_REFERENCE_PRESENT` | GD&T that needs datums must list them |
| `UNITS_CONSISTENT` | Drawing vs feature units; degrees are not treated as inches or millimetres |
| `BILATERAL_VS_UNILATERAL` | Tolerance signs and notation sanity |
| `CRITICAL_CHARACTERISTIC_SAMPLE_PLAN` | CTQ → 100% / each piece; non-CTQ → AQL |
| `NO_GAGE_AVAILABLE` | No covering inventory gage, or calibration overdue |
| `MMC_MATERIAL_CONDITION` | MMC / LMC / RFS modifiers; form controls cannot carry MMC/LMC |
| `ANGULAR_UNITS_NOT_LINEAR` | Angles stay in degrees and are not matched with linear-only gages |
| `ANGLE_MEASUREMENT_METHOD` | Angles use sine bar, CMM, or protractor |
| `THREAD_GAGE_TYPE` | Internal thread → plug gage; external thread → ring gage |
| `REFERENCE_DIMENSION` | Reference/info dims are not accept/reject |
| `SHEET_NUMBER_PRESENT` | Multi-page lists must carry a valid sheet number |

Each rule returns `pass` / `fail` / `warn`, severity, message, and whether human review is required. Items with no review-required findings are auto-approved.

## Export

Excel (`openpyxl`) and PDF (`reportlab`) include part number, drawing rev, date, prepared by, and ICP columns: item #, sheet, characteristic, nominal, tolerance, GD&T, material condition, CTQ, method/gage, sample size/frequency, reaction plan, review status.

Export is **blocked** until every flagged item is approved, no items remain rejected, and Confirm release is stored. Reprocess or a later review decision clears that sign-off until the plan is confirmed again.

## Testing

```bash
cd backend
source venv/bin/activate
pytest -q
```

Tests cover shop rules (pass and fail), 10:1 capability, range coverage, hole → pin gage, tight tolerance → CMM, MMC/angle/thread/reference/sheet rules, PDF rasterization of CTC-02, CSV validation, auth gates, and mocked live vision. They do not call the network.

## Limitations

- Mock extraction for unknown files is heuristic. Live vision needs an OpenAI key and still falls back to mock on failure.
- Plain-English view editing uses a local phrase parser unless `OPENAI_API_KEY` is set, in which case the desk asks an LLM and falls back locally on failure.
- Ask the plan is an in-app persisted thread plus an SMS-ready webhook. Real carrier SMS is out of scope until a provider is pointed at `POST /api/floor/sms`.
- NIST JSON sidecars are curated subsets, not a full balloon of every PMI annotation.
- Shop prints are original demo drawings, not OEM production packages.
- Auth is a portfolio JWT demo with seeded users, not SSO or a full identity provider.
- Gage matching is deterministic shop logic, not a calibrated MSA study.

## NIST credit

NIST CTC-01/02/03 PDFs are public-domain U.S. government works from the NIST MBE PMI Validation project. See [`samples/SOURCES.md`](samples/SOURCES.md) and [https://www.nist.gov/disclaimer](https://www.nist.gov/disclaimer).

## Frontend notes

White-labeled Inspection Plan UI for Acme Motion Systems: copper accent by default, optional teal preset in Settings. Desktop uses a left rail, center workspace, and right evidence drawer. Surfaces include login, Shop desk, Upload, Review Queue, Gage Inventory, Control Plan, Settings, zero-login `/floor` and `/inspect`, and `/ask`. Drawing detail shows multi-sheet previews, sheet numbers, MMC/LMC/RFS, reference dims, thread gage type, and confidence Accept/Edit. Review decisions stay staged until Confirm updates. Empty, loading, and error states are included. TypeScript unions use exhaustive `switch` checks.
