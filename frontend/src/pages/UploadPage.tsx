import { DragEvent, FormEvent, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api";
import { Alert, Button, MicroLabel, PageHeader, Panel } from "../components/ui";
import type { Health } from "../types";

const SAMPLES = [
  { href: "/samples/bracket_rev_c.png", label: "bracket_rev_c.png", detail: "Inch bracket, mixed flags" },
  { href: "/samples/shaft_rev_a.pdf", label: "shaft_rev_a.pdf", detail: "Metric shaft, threads and keyway" },
  { href: "/samples/housing_rev_b.png", label: "housing_rev_b.png", detail: "Missing datums, mixed units" },
  { href: "/samples/flange_rev_a.png", label: "flange_rev_a.png", detail: "Metric flange, M8 thread" },
  { href: "/samples/cover_plate_rev_b.pdf", label: "cover_plate_rev_b.pdf", detail: "1/4-20 cover, missing thickness tolerance" },
  { href: "/samples/nist_ctc_01.pdf", label: "nist_ctc_01.pdf", detail: "NIST public-domain PMI CTC-01" },
  { href: "/samples/nist_ctc_02.pdf", label: "nist_ctc_02.pdf", detail: "NIST CTC-02, 3-sheet GD&T" },
  { href: "/samples/nist_ctc_03.pdf", label: "nist_ctc_03.pdf", detail: "NIST CTC-03 sheet-metal bracket" },
  { href: "/samples/manifold_rev_a.pdf", label: "manifold_rev_a.pdf", detail: "MMC position, datums, pin-gage holes" },
  { href: "/samples/spindle_rev_b.pdf", label: "spindle_rev_b.pdf", detail: "Ring-gage thread, angle, reference dim" },
  { href: "/samples/valve_assy_rev_c.pdf", label: "valve_assy_rev_c.pdf", detail: "Two-sheet assembly and detail print" },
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
      navigate(`/drawings/${drawing.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Upload drawing"
        description="PDF or PNG. Known sample filenames map to bundled extraction JSON in mock mode"
        primary={
          <Button type="submit" form="upload-form" disabled={!file || busy}>
            {busy ? "Extracting and processing" : "Upload and process"}
          </Button>
        }
      />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(280px,0.9fr)]">
        <Panel className="p-6">
          <form id="upload-form" onSubmit={onSubmit} className="space-y-4">
            <label
              onDragOver={(event) => {
                event.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={onDrop}
              className={`flex min-h-[240px] cursor-pointer flex-col items-center justify-center rounded-card border border-dashed px-6 py-16 text-center transition-colors duration-150 ${
                dragOver ? "border-accent bg-accent-soft" : "border-line bg-canvas"
              }`}
            >
              <input
                type="file"
                accept=".pdf,.png,.jpg,.jpeg"
                className="sr-only"
                onChange={(event) => setFile(event.target.files?.[0] ?? null)}
              />
              <span className="text-base font-medium text-ink">Drop a drawing here or click to browse</span>
              <span className="mt-2 text-sm text-muted">{file ? file.name : "PDF, PNG, or JPEG"}</span>
            </label>
            {error ? <Alert tone="error">{error}</Alert> : null}
            <Button type="submit" disabled={!file || busy}>
              {busy ? "Extracting and processing" : "Upload and process"}
            </Button>
          </form>
        </Panel>

        <div className="space-y-4">
          <Panel className="p-5">
            <MicroLabel>Vision mode</MicroLabel>
            <p className="mt-3 text-sm text-secondary">
              Current mode: <span className="font-mono text-ink">{health?.vision_mode ?? "unknown"}</span>
            </p>
            <p className="mt-1 text-sm text-secondary">
              Live vision {health?.live_vision_available ? "is configured" : "is not configured; mock fallback is used"}
            </p>
          </Panel>
          <Panel className="p-5">
            <MicroLabel>Sample drawings</MicroLabel>
            <p className="mt-3 text-sm text-secondary">Download a mock print, then upload it</p>
            <ul className="mt-4 divide-y divide-line">
              {SAMPLES.map((sample) => (
                <li key={sample.href} className="py-2.5">
                  <a className="block text-sm text-accent hover:underline" href={sample.href} download>
                    {sample.label}
                  </a>
                  <p className="text-xs text-muted">{sample.detail}</p>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      </div>
    </div>
  );
}
