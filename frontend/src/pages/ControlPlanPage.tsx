import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../api";
import { Badge, ReviewBadge } from "../components/StatusBadge";
import type { ControlPlan, Drawing } from "../types";

export default function ControlPlanPage() {
  const { id } = useParams();
  const [drawings, setDrawings] = useState<Drawing[]>([]);
  const [plan, setPlan] = useState<ControlPlan | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const selectedId = id ? Number(id) : drawings.find((d) => d.plan_item_count > 0)?.id;

  useEffect(() => {
    api
      .drawings()
      .then(setDrawings)
      .catch((err: Error) => setError(err.message));
  }, []);

  useEffect(() => {
    if (!selectedId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    api
      .controlPlan(selectedId)
      .then((data) => {
        setPlan(data);
        setError(null);
      })
      .catch((err: Error) => {
        setPlan(null);
        setError(err.message);
      })
      .finally(() => setLoading(false));
  }, [selectedId]);

  async function download(kind: "xlsx" | "pdf") {
    if (!plan) return;
    let blob: Blob;
    try {
      blob = await api.exportBlob(plan.drawing.id, kind);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Export blocked");
      return;
    }
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `ICP_${plan.drawing.part_number ?? plan.drawing.id}.${kind}`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold">Inspection control plan</h2>
          <p className="mt-1 text-sm text-slate-600">
            Export includes approved and auto-approved items after every flag is resolved.
          </p>
        </div>
        <select
          className="rounded border border-slate-300 bg-white px-3 py-2 text-sm"
          value={selectedId ?? ""}
          onChange={(event) => {
            window.location.href = `/plans/${event.target.value}`;
          }}
        >
          <option value="">Select drawing</option>
          {drawings
            .filter((drawing) => drawing.plan_item_count > 0)
            .map((drawing) => (
              <option key={drawing.id} value={drawing.id}>
                {drawing.part_number ?? drawing.original_filename} ({drawing.pending_review_count} flags)
              </option>
            ))}
        </select>
      </div>

      {loading && <p className="text-sm text-slate-600">Loading control plan…</p>}
      {error && <p className="rounded border border-rose-200 bg-rose-50 p-4 text-rose-800">{error}</p>}
      {!loading && !plan && !error && (
        <p className="text-sm text-slate-600">Process a drawing to build a control plan.</p>
      )}

      {plan && (
        <>
          <div className="rounded-lg border border-ink/10 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm text-slate-600">
                  {plan.drawing.part_number} Rev {plan.drawing.drawing_rev} · {plan.drawing.title}
                </p>
                <p className="text-sm">
                  Auto-approved {plan.auto_approved_count} · Approved {plan.approved_count} · Pending{" "}
                  {plan.pending_review_count} · Rejected {plan.rejected_count}
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  disabled={!plan.export_ready}
                  onClick={() => void download("xlsx")}
                  className="rounded bg-teal px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
                >
                  Export Excel
                </button>
                <button
                  disabled={!plan.export_ready}
                  onClick={() => void download("pdf")}
                  className="rounded border border-ink/20 px-3 py-2 text-sm font-semibold disabled:opacity-50"
                >
                  Export PDF
                </button>
              </div>
            </div>
            {!plan.export_ready && (
              <p className="mt-3 rounded border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                Export is blocked until every flagged item is approved and no items remain rejected.{" "}
                <Link className="underline" to="/review">
                  Open review queue
                </Link>
              </p>
            )}
          </div>

          <div className="overflow-x-auto rounded-lg border border-ink/10 bg-white shadow-sm">
            <table className="w-full text-left text-sm">
              <thead className="border-b bg-paper text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-3 py-2">Item</th>
                  <th>Sheet</th>
                  <th>Characteristic</th>
                  <th>Nominal</th>
                  <th>Tolerance</th>
                  <th>GD&T</th>
                  <th>MMC</th>
                  <th>CTQ</th>
                  <th>Method / gage</th>
                  <th>Sample</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {plan.items.map((item) => (
                  <tr key={item.id} className={`border-b border-slate-100 ${item.is_ctq ? "bg-orange-50" : ""}`}>
                    <td className="px-3 py-2">{item.item_number}</td>
                    <td>{item.sheet ?? "—"}</td>
                    <td>
                      {item.characteristic}
                      {item.is_reference ? " (REF)" : ""}
                    </td>
                    <td>
                      {item.nominal ?? "—"} {item.unit}
                    </td>
                    <td>{item.tolerance_display}</td>
                    <td>{item.gdnt_display}</td>
                    <td>{item.material_condition ?? "—"}</td>
                    <td>{item.is_ctq ? <Badge tone="ctq">CTQ</Badge> : "—"}</td>
                    <td>{item.method_gage}</td>
                    <td>
                      {item.sample_size}
                      <div className="text-xs text-slate-500">{item.sample_frequency}</div>
                    </td>
                    <td>
                      <ReviewBadge status={item.review_status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
