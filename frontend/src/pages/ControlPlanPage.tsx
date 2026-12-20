import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api } from "../api";
import { Badge, ReviewBadge } from "../components/StatusBadge";
import { Alert, Balloon, Button, EmptyState, PageHeader, Panel, Select, Skeleton } from "../components/ui";
import type { ControlPlan, Drawing } from "../types";

export default function ControlPlanPage() {
  const { id } = useParams();
  const navigate = useNavigate();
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
      <PageHeader
        title="Inspection control plan"
        description="Export includes approved and auto-approved items after every flag is resolved"
        actions={
          <Select
            className="min-w-[220px]"
            value={selectedId ?? ""}
            onChange={(event) => {
              if (event.target.value) navigate(`/plans/${event.target.value}`);
            }}
          >
            <option value="">Select drawing</option>
            {drawings
              .filter((drawing) => drawing.plan_item_count > 0)
              .map((drawing) => (
                <option key={drawing.id} value={drawing.id}>
                  {drawing.part_number ?? drawing.original_filename} ({drawing.pending_review_count}{" "}
                  {drawing.pending_review_count === 1 ? "flag" : "flags"})
                </option>
              ))}
          </Select>
        }
      />

      {loading ? <Skeleton className="h-64 w-full" /> : null}
      {error ? <Alert tone="error">{error}</Alert> : null}
      {!loading && !plan && !error ? (
        <EmptyState
          title="No control plan yet"
          body="Process a drawing to build a control plan, then return here to export"
          action={
            <Link to="/upload">
              <Button>Upload a drawing</Button>
            </Link>
          }
        />
      ) : null}

      {plan ? (
        <>
          <Panel className="p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm text-secondary">
                  {plan.drawing.part_number} Rev {plan.drawing.drawing_rev} · {plan.drawing.title}
                </p>
                <p className="mt-2 font-mono text-sm tabular text-ink">
                  Auto-approved {plan.auto_approved_count} · Approved {plan.approved_count} · Pending{" "}
                  {plan.pending_review_count} · Rejected {plan.rejected_count}
                </p>
              </div>
              <div className="flex gap-2">
                <Button disabled={!plan.export_ready} onClick={() => void download("xlsx")}>
                  Export Excel
                </Button>
                <Button variant="secondary" disabled={!plan.export_ready} onClick={() => void download("pdf")}>
                  Export PDF
                </Button>
              </div>
            </div>
            {!plan.export_ready ? (
              <div className="mt-4">
                <Alert tone="warn">
                  Export is blocked until every flagged item is approved and no items remain rejected.{" "}
                  <Link className="underline" to="/review">
                    Open review queue
                  </Link>
                </Alert>
              </div>
            ) : null}
          </Panel>

          <Panel className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1080px] text-left text-sm">
                <thead className="border-b border-line bg-canvas text-xs text-muted">
                  <tr>
                    <th className="px-4 py-3 font-medium">Item</th>
                    <th className="px-3 py-3 font-medium">Sheet</th>
                    <th className="px-3 py-3 font-medium">Characteristic</th>
                    <th className="px-3 py-3 font-medium">Nominal</th>
                    <th className="px-3 py-3 font-medium">Tolerance</th>
                    <th className="px-3 py-3 font-medium">GD&T</th>
                    <th className="px-3 py-3 font-medium">MMC</th>
                    <th className="px-3 py-3 font-medium">CTQ</th>
                    <th className="px-3 py-3 font-medium">Method / gage</th>
                    <th className="px-3 py-3 font-medium">Sample</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {plan.items.map((item) => (
                    <tr
                      key={item.id}
                      className={`border-b border-line last:border-0 hover:bg-canvas ${item.is_ctq ? "bg-stamp-soft/40" : ""}`}
                    >
                      <td className="px-4 py-3">
                        <Balloon n={item.item_number} />
                      </td>
                      <td className="px-3 py-3 font-mono tabular">{item.sheet ?? "—"}</td>
                      <td className="px-3 py-3">
                        {item.characteristic}
                        {item.is_reference ? " (REF)" : ""}
                      </td>
                      <td className="px-3 py-3 font-mono tabular">
                        {item.nominal ?? "—"} {item.unit}
                      </td>
                      <td className="px-3 py-3 font-mono text-xs tabular">{item.tolerance_display}</td>
                      <td className="px-3 py-3">{item.gdnt_display}</td>
                      <td className="px-3 py-3">{item.material_condition ?? "—"}</td>
                      <td className="px-3 py-3">{item.is_ctq ? <Badge tone="ctq">CTQ</Badge> : "—"}</td>
                      <td className="px-3 py-3">{item.method_gage}</td>
                      <td className="px-3 py-3">
                        {item.sample_size}
                        <div className="text-xs text-muted">{item.sample_frequency}</div>
                      </td>
                      <td className="px-4 py-3">
                        <ReviewBadge status={item.review_status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        </>
      ) : null}
    </div>
  );
}
