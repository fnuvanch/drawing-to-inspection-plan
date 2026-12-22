import { FormEvent, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import { Alert, Button, Provenance } from "../components/ui";
import { useBrandTheme } from "../lib/brand-theme";
import { defectBucketValue, type DefectBucket, type FloorPlan } from "../types";

const WORK_CENTERS = ["Incoming", "Weld cell 1", "Weld cell 2", "Machine shop", "Final inspect"];
const DEFECTS: DefectBucket[] = ["0", "1", "2", "3+"];

export default function FloorInspectPage() {
  const { preset } = useBrandTheme();
  const [plans, setPlans] = useState<FloorPlan[]>([]);
  const [drawingId, setDrawingId] = useState("");
  const [serial, setSerial] = useState("");
  const [workCenter, setWorkCenter] = useState("Incoming");
  const [qty, setQty] = useState("1");
  const [defects, setDefects] = useState<DefectBucket>("0");
  const [inspector, setInspector] = useState("R. Okafor");
  const [photoName, setPhotoName] = useState<string | null>(null);
  const [photoId, setPhotoId] = useState<number | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api
      .floorPlans()
      .then((rows) => {
        setPlans(rows);
        if (rows[0]) setDrawingId(String(rows[0].drawing_id));
      })
      .catch((err: Error) => setError(err.message));
  }, []);

  const selected = plans.find((plan) => String(plan.drawing_id) === drawingId) ?? null;

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!selected) {
      setError("Process a drawing first so a control plan is available.");
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const result = await api.submitInspection({
        drawing_id: selected.drawing_id,
        part_number: selected.part_number ?? selected.title ?? "UNKNOWN",
        serial,
        work_center: workCenter,
        qty_inspected: Number(qty) || 1,
        defect_count: defectBucketValue(defects),
        inspector_name: inspector,
        photo_name: photoName ?? undefined,
        photo_id: photoId ?? undefined,
      });
      setNotice(`Inspection #${result.id} recorded for ${result.part_number} (${result.serial}).`);
      setSerial("");
      setPhotoName(null);
      setPhotoId(null);
      setPhotoPreview((current) => {
        if (current) URL.revokeObjectURL(current);
        return null;
      });
      setDefects("0");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Submit failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F8F9FB]">
      <div className="mx-auto max-w-md px-4 py-5">
        {/* Minimal Shop-Floor Top Bar */}
        <header className="flex items-center justify-between gap-2 pb-4">
          <div className="min-w-0">
            <h1 className="font-display-serif text-xl font-normal text-slate-900">Incoming inspection</h1>
            <p className="truncate text-xs text-slate-500">
              {preset.name} · {preset.plant}
            </p>
          </div>
          <label className="shrink-0">
            <span className="sr-only">Inspector name</span>
            <input
              className="t-focus w-28 rounded-full border border-slate-200 bg-white px-3 py-1 text-right text-xs font-medium text-slate-700"
              value={inspector}
              onChange={(event) => setInspector(event.target.value)}
            />
          </label>
        </header>

        {/* Single-Column Mobile Card */}
        <form onSubmit={onSubmit} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <label className="block">
            <span className="micro-label">Part / Control Plan</span>
            <select
              className="t-focus mt-1.5 h-11 w-full min-w-0 cursor-pointer rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900"
              value={drawingId}
              onChange={(event) => setDrawingId(event.target.value)}
            >
              {plans.length === 0 ? <option value="">No control plan available</option> : null}
              {plans.map((plan) => (
                <option key={plan.drawing_id} value={plan.drawing_id}>
                  {plan.part_number ?? plan.title ?? `Drawing ${plan.drawing_id}`}
                  {plan.released || plan.export_ready ? "" : " · in review"}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="micro-label">Lot / Serial number</span>
            <input
              className="t-focus mt-1.5 h-11 w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3.5 font-mono-num text-sm text-slate-900 placeholder:text-slate-400"
              value={serial}
              onChange={(event) => setSerial(event.target.value)}
              placeholder="SN-1001"
              required
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="block min-w-0">
              <span className="micro-label">Work center</span>
              <select
                className="t-focus mt-1.5 h-11 w-full min-w-0 cursor-pointer rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900"
                value={workCenter}
                onChange={(event) => setWorkCenter(event.target.value)}
              >
                {WORK_CENTERS.map((center) => (
                  <option key={center} value={center}>
                    {center}
                  </option>
                ))}
              </select>
            </label>
            <label className="block min-w-0">
              <span className="micro-label">Qty inspected</span>
              <input
                type="number"
                min={1}
                className="t-focus mt-1.5 h-11 w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3.5 font-mono-num text-sm text-slate-900"
                value={qty}
                onChange={(event) => setQty(event.target.value)}
              />
            </label>
          </div>

          <div>
            <span className="micro-label">Defects found</span>
            <div className="mt-1.5 grid grid-cols-4 gap-1.5">
              {DEFECTS.map((bucket) => {
                const active = defects === bucket;
                return (
                  <button
                    key={bucket}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setDefects(bucket)}
                    className={`t-press t-focus h-11 cursor-pointer rounded-xl font-mono-num text-sm font-semibold ${
                      active
                        ? "bg-[var(--brand,#D97706)] text-white"
                        : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    {bucket}
                  </button>
                );
              })}
            </div>
          </div>

          {selected ? (
            <div className="border-t border-slate-200 pt-3 text-xs text-slate-600">
              <Provenance>FROM RELEASED CONTROL PLAN</Provenance>
              <p className="mt-1.5 font-mono-num font-semibold text-slate-900">
                {selected.items.filter((item) => item.is_ctq).length} CTQ checks · {selected.items.length} characteristics
              </p>
              <ul className="mt-1.5 space-y-1">
                {selected.items.slice(0, 4).map((item) => (
                  <li key={item.item_number} className="truncate">
                    <span className="font-mono-num font-semibold text-slate-700">#{item.item_number}</span>{" "}
                    {item.characteristic} · {item.method_gage}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <label className="t-press t-focus flex min-h-[88px] cursor-pointer flex-col items-center justify-center overflow-hidden rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/60 p-3 text-center text-xs font-medium text-slate-600 hover:border-slate-400">
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (!file) return;
                setError(null);
                void api
                  .uploadFloorPhoto(file)
                  .then((photo) => {
                    setPhotoId(photo.id);
                    setPhotoName(photo.original_filename);
                    setPhotoPreview((current) => {
                      if (current) URL.revokeObjectURL(current);
                      return URL.createObjectURL(file);
                    });
                  })
                  .catch((err: Error) => setError(err.message));
              }}
            />
            {photoPreview ? (
              <img src={photoPreview} alt={photoName ?? "Inspection evidence"} className="max-h-40 w-full bg-white object-contain" />
            ) : photoName ? (
              photoName
            ) : (
              "+ Add inspection photo"
            )}
          </label>

          {error ? <Alert tone="error">{error}</Alert> : null}
          {notice ? <Alert tone="good">{notice}</Alert> : null}

          <Button type="submit" disabled={busy || !serial} className="h-12 w-full rounded-xl text-sm font-semibold">
            {busy ? "Recording…" : "Submit inspection"}
          </Button>
        </form>

        <p className="mt-5 text-center text-xs text-slate-500">
          Zero-login shop kiosk ·{" "}
          <Link className="font-semibold text-[var(--brand-text,#92400E)] hover:underline" to="/ask">
            Ask the plan
          </Link>
          {" · "}
          <Link className="font-semibold text-[var(--brand-text,#92400E)] hover:underline" to="/login">
            Engineer sign-in
          </Link>
        </p>
      </div>
    </div>
  );
}
