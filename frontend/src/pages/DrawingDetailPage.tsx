import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../api";
import { Badge, ReviewBadge, RuleBadge } from "../components/StatusBadge";
import { Alert, Balloon, Button, EmptyState, PageHeader, Panel, Skeleton } from "../components/ui";
import type { ControlPlan, DrawingDetail } from "../types";

export default function DrawingDetailPage() {
  const { id } = useParams();
  const drawingId = Number(id);
  const [drawing, setDrawing] = useState<DrawingDetail | null>(null);
  const [plan, setPlan] = useState<ControlPlan | null>(null);
  const [previews, setPreviews] = useState<string[]>([]);
  const [page, setPage] = useState(1);
  const [zoom, setZoom] = useState(false);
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

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-[420px] w-full" />
        <Skeleton className="h-56 w-full" />
      </div>
    );
  }
  if (error) {
    return (
      <div className="space-y-4">
        <Alert tone="error">{error}</Alert>
        <Button variant="secondary" onClick={() => void load()}>
          Try again
        </Button>
      </div>
    );
  }
  if (!drawing) return <EmptyState title="Drawing not found" body="Return to the dashboard and open a drawing from the list" />;

  const flaggedItems = plan?.items.filter((item) => item.findings.some((finding) => finding.result !== "pass")) ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${drawing.part_number ?? "Unprocessed drawing"} ${drawing.drawing_rev ? `Rev ${drawing.drawing_rev}` : ""}`}
        description={`${drawing.title ?? drawing.original_filename} · ${drawing.page_count} sheet${drawing.page_count === 1 ? "" : "s"}`}
        actions={
          <>
            <Button onClick={() => void process()} disabled={busy}>
              {busy ? "Processing" : "Re-process"}
            </Button>
            <Link to={`/plans/${drawing.id}`}>
              <Button variant="secondary">Control plan</Button>
            </Link>
          </>
        }
      />
      <p className="font-mono text-xs text-muted">{drawing.original_filename}</p>

      {drawing.vision_fallback ? (
        <Alert tone="warn">Vision fallback: {drawing.vision_fallback_reason}</Alert>
      ) : null}

      {previews.length > 0 ? (
        <Panel className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3">
            <h2 className="text-base font-medium">Drawing preview</h2>
            <div className="flex flex-wrap items-center gap-2">
              {previews.map((_, index) => (
                <button
                  key={index}
                  type="button"
                  onClick={() => setPage(index + 1)}
                  className={`h-8 rounded-control px-3 text-xs font-medium ${
                    page === index + 1 ? "bg-accent text-white" : "border border-line text-secondary hover:bg-raised"
                  }`}
                >
                  Sheet {index + 1}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setZoom((value) => !value)}
                className="h-8 rounded-control border border-line px-3 text-xs font-medium text-secondary hover:bg-raised"
              >
                {zoom ? "Fit sheet" : "Enlarge"}
              </button>
            </div>
          </div>
          <div className={`bg-canvas p-4 ${zoom ? "overflow-auto" : ""}`}>
            <img
              src={previews[page - 1]}
              alt={`Sheet ${page} of ${drawing.original_filename}`}
              className={`mx-auto rounded-control border border-line bg-white object-contain ${
                zoom ? "max-h-none w-[140%] max-w-none" : "max-h-[720px] w-full"
              }`}
            />
          </div>
          {previews.length > 1 ? (
            <div className="flex gap-2 overflow-x-auto border-t border-line px-4 py-3">
              {previews.map((url, index) => (
                <button
                  key={url}
                  type="button"
                  onClick={() => setPage(index + 1)}
                  className={`shrink-0 overflow-hidden rounded-control border ${
                    page === index + 1 ? "border-accent" : "border-line"
                  }`}
                >
                  <img src={url} alt="" className="h-16 w-24 object-cover object-top" />
                </button>
              ))}
            </div>
          ) : null}
        </Panel>
      ) : (
        <EmptyState title="No sheet preview" body="Process the drawing to rasterize each sheet" />
      )}

      <Panel className="overflow-hidden">
        <div className="border-b border-line px-5 py-4">
          <h2 className="text-base font-medium">Extracted features</h2>
        </div>
        {drawing.features.length === 0 ? (
          <p className="px-5 py-6 text-sm text-secondary">No extraction yet. Process the drawing to populate characteristics</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[960px] text-left text-sm">
              <thead className="border-b border-line bg-canvas text-xs text-muted">
                <tr>
                  <th className="px-4 py-3 font-medium">Item</th>
                  <th className="px-3 py-3 font-medium">Sheet</th>
                  <th className="px-3 py-3 font-medium">Characteristic</th>
                  <th className="px-3 py-3 font-medium">Nominal</th>
                  <th className="px-3 py-3 font-medium">Tol + / −</th>
                  <th className="px-3 py-3 font-medium">GD&T</th>
                  <th className="px-3 py-3 font-medium">MMC</th>
                  <th className="px-3 py-3 font-medium">CTQ</th>
                  <th className="px-3 py-3 font-medium">Confidence</th>
                  <th className="px-3 py-3 font-medium">Gage</th>
                  <th className="px-4 py-3 font-medium">Review</th>
                </tr>
              </thead>
              <tbody>
                {drawing.features.map((feature, index) => {
                  const item = plan?.items.find((row) => row.feature_id === feature.id);
                  return (
                    <tr key={feature.id} className="border-b border-line align-top last:border-0 hover:bg-canvas">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <Balloon n={item?.item_number ?? index + 1} />
                          <span className="font-mono text-xs text-muted">{feature.feature_key}</span>
                        </div>
                      </td>
                      <td className="px-3 py-3 font-mono tabular">{feature.sheet ?? "—"}</td>
                      <td className="px-3 py-3">
                        {feature.characteristic}
                        {feature.is_reference ? " (REF)" : ""}
                        {feature.thread_internal === true ? " · plug" : ""}
                        {feature.thread_internal === false ? " · ring" : ""}
                        {feature.angle_method ? ` · ${feature.angle_method}` : ""}
                      </td>
                      <td className="px-3 py-3 font-mono tabular">
                        {feature.nominal ?? "—"} {feature.unit}
                      </td>
                      <td className="px-3 py-3 font-mono tabular">
                        {feature.is_reference
                          ? "REF"
                          : `${feature.tolerance_plus ?? "—"} / ${feature.tolerance_minus ?? "—"}`}
                      </td>
                      <td className="px-3 py-3">
                        {feature.gdnt_symbol ?? "—"} {feature.gdnt_value ?? ""}
                      </td>
                      <td className="px-3 py-3">{feature.material_condition ?? "—"}</td>
                      <td className="px-3 py-3">{feature.is_ctq ? <Badge tone="ctq">CTQ</Badge> : "—"}</td>
                      <td className={`px-3 py-3 font-mono tabular ${feature.confidence < 0.75 ? "font-medium text-stamp" : ""}`}>
                        {feature.confidence.toFixed(2)}
                      </td>
                      <td className="px-3 py-3">{item?.method_gage ?? "—"}</td>
                      <td className="px-4 py-3">{item ? <ReviewBadge status={item.review_status} /> : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {plan ? (
        <Panel className="p-5">
          <h2 className="text-base font-medium">Rule findings</h2>
          {flaggedItems.length === 0 ? (
            <p className="mt-3 text-sm text-secondary">No flagged findings on this plan</p>
          ) : (
            <div className="mt-4 space-y-3">
              {flaggedItems.map((item) => {
                const flags = item.findings.filter((finding) => finding.result !== "pass");
                return (
                  <div key={item.id} className="rounded-control border border-line p-4">
                    <div className="mb-2 flex flex-wrap items-center gap-2">
                      <Balloon n={item.item_number} />
                      <span className="font-medium">
                        {item.sheet ? `Sheet ${item.sheet} · ` : ""}
                        {item.characteristic}
                      </span>
                      <ReviewBadge status={item.review_status} />
                    </div>
                    <ul className="space-y-2 text-sm">
                      {flags.map((finding) => (
                        <li key={finding.id} className="flex flex-wrap gap-2">
                          <RuleBadge result={finding.result} />
                          <span>
                            <span className="font-mono text-xs text-muted">{finding.rule_id}</span> {finding.message}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          )}
        </Panel>
      ) : null}
    </div>
  );
}
