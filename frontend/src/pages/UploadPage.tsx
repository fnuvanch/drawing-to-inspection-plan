import { DragEvent, FormEvent, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Download, FileUp, Upload } from "lucide-react";
import { api } from "../api";
import { REFRESH_EVENT } from "../components/Layout";
import { Alert, Button, MicroLabel, PageHeader, Panel, Provenance } from "../components/ui";
import type { Health } from "../types";

const SAMPLES = [
  { href: "/samples/manifold_rev_a.pdf", label: "manifold_rev_a.pdf", detail: "MMC position, datums, pin-gage holes" },
  { href: "/samples/nist_ctc_02.pdf", label: "nist_ctc_02.pdf", detail: "NIST CTC-02 · 3-sheet GD&T assembly" },
  { href: "/samples/spindle_rev_b.pdf", label: "spindle_rev_b.pdf", detail: "External ring-gage thread, 15° angle, REF dim" },
  { href: "/samples/valve_assy_rev_c.pdf", label: "valve_assy_rev_c.pdf", detail: "Two-sheet assembly & detail print" },
  { href: "/samples/bracket_rev_c.png", label: "bracket_rev_c.png", detail: "Inch bracket with mixed rule flags" },
  { href: "/samples/shaft_rev_a.pdf", label: "shaft_rev_a.pdf", detail: "Metric shaft, threads & keyway" },
  { href: "/samples/housing_rev_b.png", label: "housing_rev_b.png", detail: "Missing datums & mixed units" },
  { href: "/samples/flange_rev_a.png", label: "flange_rev_a.png", detail: "Metric flange, pilot bore & M8 thread" },
  { href: "/samples/cover_plate_rev_b.pdf", label: "cover_plate_rev_b.pdf", detail: "1/4-20 cover, missing thickness tolerance" },
  { href: "/samples/nist_ctc_01.pdf", label: "nist_ctc_01.pdf", detail: "NIST public-domain PMI CTC-01" },
  { href: "/samples/nist_ctc_03.pdf", label: "nist_ctc_03.pdf", detail: "NIST CTC-03 sheet-metal bracket" },
];

export default function UploadPage() {
  const navigate = useNavigate();
  const [file, setFile] = useState<File | null>(null);
  const [health, setHealth] = useState<Health | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);

  useEffect(() => {
    api.health().then(setHealth).catch(() => setHealth(null));
  }, []);

  function onDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    setDragOver(false);
    const dropped = event.dataTransfer.files[0];
    if (dropped) setFile(dropped);
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const drawing = await api.upload(file);
      await api.process(drawing.id);
      window.dispatchEvent(new CustomEvent(REFRESH_EVENT));
      navigate(`/drawings/${drawing.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Upload engineering print"
        description="Rasterize multi-sheet PDFs or PNGs, extract ballooned GD&T characteristics, and match calibrated crib gages"
        primary={
          <Button type="submit" form="upload-form" disabled={!file || busy}>
            <Upload size={14} strokeWidth={2} aria-hidden="true" />
            <span>{busy ? "Extracting & matching…" : "Upload & process"}</span>
          </Button>
        }
      />

      <div className="flex flex-col gap-6 xl:flex-row xl:items-start">
        {/* Zone B: Dropzone */}
        <div className="min-w-0 flex-1">
          <Panel className="p-5 sm:p-6">
            <form id="upload-form" onSubmit={onSubmit} className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <Provenance>FROM BALLOONED DWG · PDF / PNG</Provenance>
                <span className="font-mono-num text-[11px] text-slate-500">
                  Vision: {health?.vision_mode ?? "mock"}
                </span>
              </div>

              <label
                onDragOver={(event) => {
                  event.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={onDrop}
                className={`t-press t-focus flex min-h-[260px] cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-14 text-center ${
                  dragOver
                    ? "border-[var(--brand,#D97706)] bg-[var(--brand-soft,#FEF3C7)]/50"
                    : "border-slate-300 bg-slate-50/60 hover:border-slate-400 hover:bg-slate-50"
                }`}
              >
                <input
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg"
                  className="sr-only"
                  onChange={(event) => setFile(event.target.files?.[0] ?? null)}
                />
                <FileUp size={24} strokeWidth={1.6} className="text-[var(--brand,#D97706)]" aria-hidden="true" />
                <span className="mt-3 text-sm font-semibold text-slate-900">
                  {file ? file.name : "Drop an engineering print here or click to browse"}
                </span>
                <span className="mt-1 text-xs text-slate-500">
                  {file ? `${(file.size / 1024).toFixed(1)} KB ready for rasterization` : "Supports multi-page PDF, PNG, or JPEG prints"}
                </span>
              </label>

              {error ? <Alert tone="error">{error}</Alert> : null}

              <div className="flex items-center justify-between gap-3 pt-1">
                <p className="text-xs text-slate-500">
                  All sheets rasterize uncropped before GD&T extraction and 18-rule metrology evaluation.
                </p>
                <Button type="submit" disabled={!file || busy}>
                  {busy ? "Processing…" : "Upload & process"}
                </Button>
              </div>
            </form>
          </Panel>
        </div>

        {/* Zone C: Vision Status & Sample Prints Drawer (360px) */}
        <aside className="w-full shrink-0 space-y-4 xl:w-[360px]">
          <Panel className="space-y-2 p-4">
            <MicroLabel>Extraction pipeline</MicroLabel>
            <p className="text-xs text-slate-700">
              Active vision mode: <span className="font-mono-num font-semibold text-slate-900">{health?.vision_mode ?? "mock"}</span>
            </p>
            <p className="text-xs leading-relaxed text-slate-500">
              {health?.live_vision_available
                ? "Live vision API key detected. All rasterized sheets are sent to the vision model with JSON schema validation."
                : "Running deterministic bundled sidecars for sample prints and heuristic extraction with confidence flags for unknown files."}
            </p>
          </Panel>

          <Panel className="overflow-hidden">
            <div className="border-b border-slate-200 px-4 py-3">
              <MicroLabel>Bundled sample prints</MicroLabel>
              <p className="mt-1 text-xs text-slate-500">Download a print, then drop it into the uploader</p>
            </div>
            <ul className="divide-y divide-slate-100 px-4">
              {SAMPLES.map((sample) => (
                <li key={sample.href} className="flex items-start justify-between gap-2 py-2.5">
                  <div className="min-w-0">
                    <a
                      className="t-focus block truncate font-mono-num text-xs font-semibold text-[var(--brand-text,#92400E)] hover:underline"
                      href={sample.href}
                      download
                    >
                      {sample.label}
                    </a>
                    <p className="mt-0.5 text-[11px] text-slate-500">{sample.detail}</p>
                  </div>
                  <a
                    href={sample.href}
                    download
                    aria-label={`Download ${sample.label}`}
                    className="t-press t-focus mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-slate-900"
                  >
                    <Download size={12} aria-hidden="true" />
                  </a>
                </li>
              ))}
            </ul>
          </Panel>
        </aside>
      </div>
    </div>
  );
}
