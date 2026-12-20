import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api } from "../api";
import { PlainEnglishBar } from "../components/PlainEnglishBar";
import { Badge, ReviewBadge } from "../components/StatusBadge";
import { Alert, Balloon, Button, Callout, EmptyState, KpiStrip, PageHeader, Panel, SectionHead, Select, Skeleton } from "../components/ui";
import type { ParsedView } from "../plainEnglish";
import type { ControlPlan, Drawing } from "../types";
import { displaySheet } from "../types";

export default function ControlPlanPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [drawings, setDrawings] = useState<Drawing[]>([]);
  const [plan, setPlan] = useState<ControlPlan | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [parsed, setParsed] = useState<ParsedView | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [releasing, setReleasing] = useState(false);
  const selectedDrawingId = id ? Number(id) : drawings.find((d) => d.plan_item_count > 0)?.id;

  useEffect(() => {
    api
      .drawings()
      .then(setDrawings)
      .catch((err: Error) => setError(err.message));
  }, []);

  useEffect(() => {
    if (!selectedDrawingId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    api
      .controlPlan(selectedDrawingId)
      .then((data) => {
        setPlan(data);
        setSelectedId(data.items[0]?.id ?? null);
        setError(null);
      })
      .catch((err: Error) => {
        setPlan(null);
        setError(err.message);
      })
      .finally(() => setLoading(false));
  }, [selectedDrawingId]);

  const visible = useMemo(() => {
    if (!plan) return [];
    const rows = plan.items.filter((item) => {
      if (!parsed) return true;
      const haystack = `${item.characteristic} ${item.method_gage} ${plan.drawing.part_number ?? ""} ${plan.drawing.original_filename}`.toLowerCase();
      if (parsed.ctq && !item.is_ctq) return false;
      if (parsed.nist && !haystack.includes("nist")) return false;
      if (parsed.drawing && !haystack.includes(parsed.drawing.toLowerCase())) return false;
      if (parsed.search && !haystack.includes(parsed.search)) return false;
      if (parsed.sheet && (item.sheet ?? 1) !== parsed.sheet) return false;
      if (parsed.lowConfidence && item.confidence >= 0.75) return false;
      if (parsed.rule && !item.findings.some((finding) => finding.rule_id === parsed.rule)) return false;
      switch (parsed.status) {
        case "all":
          return true;
        case "pending":
          return item.review_status === "pending_review";
        case "approved":
          return item.review_status === "approved" || item.review_status === "auto_approved";
        case "rejected":
          return item.review_status === "rejected";
        default: {
          const _exhaustive: never = parsed.status;
          return _exhaustive;
        }
      }
    });
    if (parsed?.groupBy === "sheet") {
      return [...rows].sort((a, b) => (a.sheet ?? 1) - (b.sheet ?? 1) || a.item_number - b.item_number);
    }
    if (parsed?.groupBy === "status") {
      return [...rows].sort((a, b) => a.review_status.localeCompare(b.review_status));
    }
    return rows;
  }, [plan, parsed]);

  async function download(kind: "xlsx" | "pdf") {
    if (!plan || !plan.released) return;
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

  async function confirmRelease() {
    if (!plan) return;
    setReleasing(true);
    try {
      await api.releasePlan(plan.drawing.id);
      const refreshed = await api.controlPlan(plan.drawing.id);
      setPlan(refreshed);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not confirm release");
    } finally {
      setReleasing(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Inspection control plan"
        description="Nothing released until sign-off. Export stays staged until you confirm release"
        secondary={
          <Select
            className="min-w-[220px]"
            value={selectedDrawingId ?? ""}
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
        primary={
          <Button disabled={!plan?.flags_cleared || plan.released || releasing} onClick={() => void confirmRelease()}>
            {plan?.released ? "Released" : releasing ? "Releasing" : "Confirm release"}
          </Button>
        }
      />

      {plan ? (
        <KpiStrip
          items={[
            { label: "Auto-approved", value: String(plan.auto_approved_count), note: "No human flag" },
            { label: "Approved", value: String(plan.approved_count), note: "Signed off in review" },
            { label: "Pending", value: String(plan.pending_review_count), note: "Still in the queue" },
            { label: "Rejected", value: String(plan.rejected_count), note: "Blocks export" },
          ]}
        />
      ) : null}

      <PlainEnglishBar onApply={setParsed} />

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
            {!plan.flags_cleared ? (
              <div className="mt-4">
                <Alert tone="warn">
                  Export is blocked until every flagged item is approved and no items remain rejected.{" "}
                  <Link className="underline" to="/review">
                    Open review queue
                  </Link>
                </Alert>
              </div>
            ) : (
              <div className="mt-4">
                <Callout tone={plan.released ? "good" : "warn"}>
                  {plan.released
                    ? `Release confirmed${plan.released_by ? ` by ${plan.released_by}` : ""}. Excel and PDF export are now available.`
                    : "Approve to write back. Confirm release before the plan leaves the desk."}
                </Callout>
              </div>
            )}
          </Panel>

          <Panel className="overflow-hidden">
            <SectionHead title="Plan items · drafted from extraction" hint="Nothing released until sign-off" />
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1080px] text-left text-sm">
                <thead className="border-b border-line bg-raised">
                  <tr>
                    <th className="micro px-4 py-3">Item</th>
                    <th className="micro px-3 py-3">Sheet</th>
                    <th className="micro px-3 py-3">Characteristic</th>
                    <th className="micro px-3 py-3">Nominal</th>
                    <th className="micro px-3 py-3">Tolerance</th>
                    <th className="micro px-3 py-3">GD&T</th>
                    <th className="micro px-3 py-3">MMC</th>
                    <th className="micro px-3 py-3">CTQ</th>
                    <th className="micro px-3 py-3">Method / gage</th>
                    <th className="micro px-3 py-3">Sample</th>
                    <th className="micro px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((item) => (
                    <tr
                      key={item.id}
                      onClick={() => setSelectedId(item.id)}
                      className={`cursor-pointer border-b border-line last:border-0 ${
                        selectedId === item.id ? "border-l-4 border-l-accent bg-accent-soft/60" : item.is_ctq ? "bg-accent-soft/30" : "hover:bg-raised"
                      }`}
                    >
                      <td className="px-4 py-3">
                        <Balloon n={item.item_number} />
                      </td>
                      <td className="px-3 py-3 font-mono tabular">{displaySheet(item.sheet)}</td>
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
