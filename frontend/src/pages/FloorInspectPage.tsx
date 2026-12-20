import { FormEvent, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import { Alert, Button } from "../components/ui";
import { DEFAULT_THEME } from "../theme";
import { defectBucketValue, type DefectBucket, type FloorPlan } from "../types";

const WORK_CENTERS = ["Incoming", "Weld cell 1", "Weld cell 2", "Machine shop", "Final inspect"];
const DEFECTS: DefectBucket[] = ["0", "1", "2", "3+"];

export default function FloorInspectPage() {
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
      setNotice(`Inspection ${result.id} saved for ${result.part_number} serial ${result.serial}.`);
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
    <div className="mx-auto min-h-screen max-w-md bg-canvas px-4 py-4">
      <header className="flex items-center justify-between border-b border-line pb-3">
        <div>
          <p className="text-sm font-medium text-ink">Incoming inspection</p>
          <p className="text-xs text-muted">{DEFAULT_THEME.customerName}</p>
        </div>
        <label className="text-right text-sm text-secondary">
          <span className="sr-only">Submitter name</span>
          <input
            className="w-28 bg-transparent text-right text-sm text-ink"
            value={inspector}
            onChange={(event) => setInspector(event.target.value)}
          />
        </label>
      </header>

      <form onSubmit={onSubmit} className="mt-5 space-y-4">
        <label className="block">
          <span className="micro">Part number</span>
          <select
            className="mt-2 h-12 w-full rounded-card border border-line bg-surface px-4 text-base"
            value={drawingId}
            onChange={(event) => setDrawingId(event.target.value)}
          >
            {plans.length === 0 ? <option value="">No control plan yet</option> : null}
            {plans.map((plan) => (
              <option key={plan.drawing_id} value={plan.drawing_id}>
                {plan.part_number ?? plan.title ?? `Drawing ${plan.drawing_id}`}
                {plan.released || plan.export_ready ? "" : " · in review"}
              </option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="micro">Serial</span>
          <input
            className="mt-2 h-12 w-full rounded-card border border-line bg-surface px-4 text-base"
            value={serial}
            onChange={(event) => setSerial(event.target.value)}
            placeholder="SN-1001"
            required
          />
        </label>

        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="micro">Work center</span>
            <select
              className="mt-2 h-12 w-full rounded-card border border-line bg-surface px-3 text-base"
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
          <label className="block">
            <span className="micro">Qty inspected</span>
            <input
              type="number"
              min={1}
              className="mt-2 h-12 w-full rounded-card border border-line bg-surface px-4 text-base"
              value={qty}
              onChange={(event) => setQty(event.target.value)}
            />
          </label>
        </div>

        <div>
          <span className="micro">Defects found</span>
          <div className="mt-2 grid grid-cols-4 gap-2">
            {DEFECTS.map((bucket) => (
              <button
                key={bucket}
                type="button"
                onClick={() => setDefects(bucket)}
                className={`h-12 rounded-pill text-sm font-medium ${
                  defects === bucket ? "bg-accent text-white" : "border border-line bg-surface text-ink"
                }`}
              >
                {bucket}
              </button>
            ))}
          </div>
        </div>

        {selected ? (
          <div className="rounded-card border border-line bg-surface px-4 py-3 text-sm text-secondary">
            <p className="micro">From the control plan</p>
            <p className="mt-2">
              {selected.items.filter((item) => item.is_ctq).length} CTQ checks · {selected.items.length} characteristics
            </p>
            <ul className="mt-2 space-y-1 text-xs">
              {selected.items.slice(0, 4).map((item) => (
                <li key={item.item_number}>
                  #{item.item_number} {item.characteristic} · {item.method_gage}
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <label className="flex min-h-[96px] cursor-pointer flex-col items-center justify-center overflow-hidden rounded-card border border-dashed border-line bg-surface text-sm text-secondary">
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
            <img src={photoPreview} alt={photoName ?? "Inspection photo"} className="max-h-40 w-full object-contain" />
          ) : photoName ? (
            photoName
          ) : (
            "+ Add photo"
          )}
        </label>

        {error ? <Alert tone="error">{error}</Alert> : null}
        {notice ? <Alert tone="good">{notice}</Alert> : null}

        <Button type="submit" disabled={busy || !serial} className="h-12 w-full text-base">
          {busy ? "Submitting" : "Submit inspection"}
        </Button>
      </form>

      <p className="mt-6 text-center text-xs text-muted">
        Zero-login kiosk ·{" "}
        <Link className="text-accent hover:underline" to="/ask">
          Ask the plan
        </Link>
        {" · "}
        <Link className="text-accent hover:underline" to="/login">
          Engineer sign-in
        </Link>
      </p>
    </div>
  );
}
