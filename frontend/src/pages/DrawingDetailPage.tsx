import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../api";
import { Badge, ReviewBadge, RuleBadge } from "../components/StatusBadge";
import type { ControlPlan, DrawingDetail } from "../types";

export default function DrawingDetailPage() {
  const { id } = useParams();
  const drawingId = Number(id);
  const [drawing, setDrawing] = useState<DrawingDetail | null>(null);
  const [plan, setPlan] = useState<ControlPlan | null>(null);
  const [previews, setPreviews] = useState<string[]>([]);
  const [page, setPage] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const detail = await api.drawing(drawingId);
      setDrawing(detail);
      if (detail.plan_item_count > 0) {
        setPlan(await api.controlPlan(drawingId));
      } else {
        setPlan(null);
      }
      const urls: string[] = [];
      for (let sheet = 1; sheet <= (detail.page_count || 1); sheet += 1) {
        urls.push(await api.previewBlob(drawingId, sheet));
      }
      setPreviews((current) => {
        current.forEach((url) => URL.revokeObjectURL(url));
        return urls;
      });
      setPage(1);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load drawing");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    return () => {
      setPreviews((current) => {
        current.forEach((url) => URL.revokeObjectURL(url));
        return [];
      });
    };
  }, [drawingId]);

  async function process() {
    setBusy(true);
    try {
      const result = await api.process(drawingId);
      setDrawing(result.drawing);
      setPlan(result.plan);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Process failed");
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <p className="text-sm text-slate-600">Loading drawing…</p>;
  if (error) return <p className="rounded border border-rose-200 bg-rose-50 p-4 text-rose-800">{error}</p>;
  if (!drawing) return <p>Drawing not found.</p>;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-wide text-slate-500">{drawing.original_filename}</p>
          <h2 className="text-2xl font-semibold">
            {drawing.part_number ?? "Unprocessed drawing"} {drawing.drawing_rev ? `Rev ${drawing.drawing_rev}` : ""}
          </h2>
          <p className="text-sm text-slate-600">{drawing.title}</p>
          <p className="text-xs text-slate-500">{drawing.page_count} sheet{drawing.page_count === 1 ? "" : "s"}</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => void process()}
            disabled={busy}
            className="rounded bg-teal px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            {busy ? "Processing…" : "Re-process"}
          </button>
          <Link to={`/plans/${drawing.id}`} className="rounded border border-ink/20 px-3 py-2 text-sm">
            Control plan
          </Link>
        </div>
      </div>

      {drawing.vision_fallback && (
        <p className="rounded border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          Vision fallback: {drawing.vision_fallback_reason}
        </p>
      )}

      {previews.length > 0 && (
        <section className="rounded-lg border border-ink/10 bg-white p-5 shadow-sm">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-semibold">Drawing preview</h3>
            <div className="flex gap-2">
              {previews.map((_, index) => (
                <button
                  key={index}
                  onClick={() => setPage(index + 1)}
                  className={`rounded px-2 py-1 text-xs ${page === index + 1 ? "bg-teal text-white" : "border border-slate-300"}`}
                >
                  Sheet {index + 1}
                </button>
              ))}
            </div>
          </div>
          <img
            src={previews[page - 1]}
            alt={`Sheet ${page} preview`}
            className="max-h-[640px] w-full rounded border border-slate-200 object-contain bg-white"
          />
        </section>
      )}

      <section className="rounded-lg border border-ink/10 bg-white p-5 shadow-sm">
        <h3 className="mb-3 font-semibold">Extracted features</h3>
        {drawing.features.length === 0 ? (
          <p className="text-sm text-slate-600">No extraction yet. Process the drawing to populate characteristics.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="py-2">ID</th>
                  <th>Sheet</th>
                  <th>Characteristic</th>
                  <th>Nominal</th>
                  <th>Tol + / −</th>
                  <th>GD&T</th>
                  <th>MMC</th>
                  <th>CTQ</th>
                  <th>Confidence</th>
                  <th>Gage</th>
                  <th>Review</th>
                </tr>
              </thead>
              <tbody>
                {drawing.features.map((feature) => {
                  const item = plan?.items.find((row) => row.feature_id === feature.id);
                  return (
                    <tr key={feature.id} className="border-b border-slate-100 align-top">
                      <td className="py-2 font-mono text-xs">{feature.feature_key}</td>
                      <td>{feature.sheet ?? "—"}</td>
                      <td>
                        {feature.characteristic}
                        {feature.is_reference ? " (REF)" : ""}
                        {feature.thread_internal === true ? " · plug" : ""}
                        {feature.thread_internal === false ? " · ring" : ""}
                        {feature.angle_method ? ` · ${feature.angle_method}` : ""}
                      </td>
                      <td>
                        {feature.nominal ?? "—"} {feature.unit}
                      </td>
                      <td>
                        {feature.is_reference
                          ? "REF"
                          : `${feature.tolerance_plus ?? "—"} / ${feature.tolerance_minus ?? "—"}`}
                      </td>
                      <td>
                        {feature.gdnt_symbol ?? "—"} {feature.gdnt_value ?? ""}
                      </td>
                      <td>{feature.material_condition ?? "—"}</td>
                      <td>{feature.is_ctq ? <Badge tone="ctq">CTQ</Badge> : "—"}</td>
                      <td className={feature.confidence < 0.75 ? "font-semibold text-copper" : ""}>
                        {feature.confidence.toFixed(2)}
                      </td>
                      <td>{item?.method_gage ?? "—"}</td>
                      <td>{item ? <ReviewBadge status={item.review_status} /> : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {plan && (
        <section className="rounded-lg border border-ink/10 bg-white p-5 shadow-sm">
          <h3 className="mb-3 font-semibold">Rule findings</h3>
          <div className="space-y-3">
            {plan.items.map((item) => {
              const flags = item.findings.filter((finding) => finding.result !== "pass");
              if (flags.length === 0) return null;
              return (
                <div key={item.id} className="rounded border border-slate-200 p-3">
                  <div className="mb-2 flex items-center gap-2">
                    <span className="font-medium">
                      #{item.item_number} {item.sheet ? `Sh ${item.sheet} · ` : ""}
                      {item.characteristic}
                    </span>
                    <ReviewBadge status={item.review_status} />
                  </div>
                  <ul className="space-y-1 text-sm">
                    {flags.map((finding) => (
                      <li key={finding.id} className="flex gap-2">
                        <RuleBadge result={finding.result} />
                        <span>
                          <strong>{finding.rule_id}</strong> — {finding.message}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
