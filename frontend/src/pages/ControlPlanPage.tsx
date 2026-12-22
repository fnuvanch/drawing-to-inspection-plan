import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Check, Download, FileSpreadsheet } from "lucide-react";
import { api } from "../api";
import { REFRESH_EVENT } from "../components/Layout";
import { PlainEnglishBar } from "../components/PlainEnglishBar";
import { Badge, ReviewBadge } from "../components/StatusBadge";
import {
  Alert,
  Balloon,
  Button,
  Callout,
  CopyButton,
  EmptyState,
  KpiStrip,
  MetaGrid,
  MicroLabel,
  PageHeader,
  Panel,
  Provenance,
  SectionHead,
  Select,
  Skeleton,
} from "../components/ui";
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
      const haystack = `${item.characteristic} ${item.method_gage} ${item.gdnt_display} ${plan.drawing.part_number ?? ""} ${plan.drawing.original_filename}`.toLowerCase();
      if (parsed.ctq && !item.is_ctq) return false;
      if (parsed.gdt && (!item.gdnt_display || item.gdnt_display === "—")) return false;
      if (parsed.nist && !haystack.includes("nist")) return false;
      if (parsed.drawing && !haystack.includes(parsed.drawing.toLowerCase())) return false;
      if (parsed.search && !haystack.includes(parsed.search)) return false;
      if (parsed.sheet !== null && (item.sheet ?? 1) !== parsed.sheet) return false;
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

  const selectedItem = useMemo(
    () => visible.find((item) => item.id === selectedId) ?? visible[0] ?? null,
    [visible, selectedId],
  );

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
      window.dispatchEvent(new CustomEvent(REFRESH_EVENT));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not confirm release");
    } finally {
      setReleasing(false);
    }
  }

  const planSummaryText = plan
    ? `${plan.drawing.part_number ?? "Part"} Rev ${plan.drawing.drawing_rev ?? "—"} · ${plan.items.length} characteristics · ${
        plan.released ? "RELEASED" : "STAGED"
      }`
    : "";

  return (
    <div className="space-y-5">
      <PageHeader
        title="Inspection control plan"
        description={
          plan
            ? `${plan.drawing.part_number ?? plan.drawing.original_filename} ${plan.drawing.drawing_rev ? `Rev ${plan.drawing.drawing_rev}` : ""} · AS9102 / AIAG PPAP release gate`
            : "Export stays staged until every rule flag clears and release is signed off"
        }
        secondary={
          <Select
            className="w-60"
            value={selectedDrawingId ?? ""}
            aria-label="Select drawing control plan"
            onChange={(event) => {
              if (event.target.value) navigate(`/plans/${event.target.value}`);
            }}
          >
            <option value="">Select drawing…</option>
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
            <Check size={14} strokeWidth={2.2} aria-hidden="true" />
            <span>{plan?.released ? "Control Plan Approved" : releasing ? "Approving…" : "Approve Control Plan"}</span>
          </Button>
        }
      />

      {error ? <Alert tone="error">{error}</Alert> : null}
      {loading ? <Skeleton className="h-64 w-full" /> : null}

      {!loading && !plan && !error ? (
        <EmptyState
          title="No control plan yet"
          body="Upload and process an engineering print to generate a ballooned Inspection Control Plan."
          action={
            <Link to="/upload">
              <Button>Upload a drawing</Button>
            </Link>
          }
        />
      ) : null}

      {plan ? (
        <div className="flex flex-col gap-6 xl:flex-row xl:items-start">
          {/* Zone B: KPI Strip + Plain-English Filter + Master Control Plan Table */}
          <div className="min-w-0 flex-1 space-y-5">
            <KpiStrip
              items={[
                { label: "Auto-approved", value: String(plan.auto_approved_count), note: "Passed all 18 shop rules" },
                { label: "Engineer approved", value: String(plan.approved_count), note: "Signed off in review queue" },
                { label: "Pending flags", value: String(plan.pending_review_count), note: "Blocks release until resolved" },
                { label: "Rejected", value: String(plan.rejected_count), note: "Requires print revision" },
              ]}
            />

            <PlainEnglishBar
              value={parsed}
              onApply={setParsed}
              suggestions={["CTQ", "GD&T", "Pending", "Approved", "Sheet 2"]}
              placeholder='Filter plan rows: "CTQ", "GD&T", "sheet 2", "group by sheet"'
            />

            <Panel className="overflow-hidden">
              <SectionHead
                title="Control plan matrix"
                hint="AS9102 / AIAG PPAP"
                right={<span className="font-mono-num text-[11px] text-slate-500">{visible.length} items</span>}
              />
              <div className="overflow-x-auto">
                <table className="w-full min-w-[920px] text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50/80">
                    <tr>
                      <th className="micro-label px-4 py-2.5">Balloon</th>
                      <th className="micro-label px-2.5 py-2.5">Sheet</th>
                      <th className="micro-label px-3 py-2.5">Characteristic</th>
                      <th className="micro-label px-3 py-2.5">Nominal</th>
                      <th className="micro-label px-3 py-2.5">Tolerance</th>
                      <th className="micro-label px-3 py-2.5">GD&T</th>
                      <th className="micro-label px-3 py-2.5">CTQ</th>
                      <th className="micro-label px-3 py-2.5">Method / gage</th>
                      <th className="micro-label px-3 py-2.5">Sample</th>
                      <th className="micro-label px-4 py-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {visible.map((item) => {
                      const active = selectedItem?.id === item.id;
                      return (
                        <tr
                          key={item.id}
                          aria-selected={active}
                          onClick={() => setSelectedId(item.id)}
                          className={`t-focus cursor-pointer transition-colors ${
                            active
                              ? "border-l-[3px] border-l-[var(--brand,#D97706)] bg-[var(--brand-soft,#FEF3C7)]/40"
                              : "border-l-[3px] border-l-transparent hover:bg-slate-50"
                          }`}
                        >
                          <td className="px-4 py-3">
                            <Balloon n={item.item_number} active={active} />
                          </td>
                          <td className="px-2.5 py-3 font-mono-num text-xs text-slate-600">{displaySheet(item.sheet)}</td>
                          <td className="px-3 py-3 font-medium text-slate-900">
                            {item.characteristic}
                            {item.is_reference ? " (REF)" : ""}
                          </td>
                          <td className="px-3 py-3 font-mono-num text-xs text-slate-800">
                            {item.nominal ?? "—"} {item.unit}
                          </td>
                          <td className="px-3 py-3 font-mono-num text-xs text-slate-600">{item.tolerance_display}</td>
                          <td className="px-3 py-3 font-mono-num text-xs text-slate-700">
                            {item.gdnt_display}
                            {item.material_condition ? ` (${item.material_condition})` : ""}
                          </td>
                          <td className="px-3 py-3">{item.is_ctq ? <Badge tone="ctq">CTQ</Badge> : "—"}</td>
                          <td className="px-3 py-3 text-xs text-slate-700">{item.method_gage}</td>
                          <td className="px-3 py-3 text-xs text-slate-700">
                            <span className="font-mono-num font-medium">{item.sample_size}</span>
                            <div className="text-[11px] text-slate-500">{item.sample_frequency}</div>
                          </td>
                          <td className="px-4 py-3">
                            <ReviewBadge status={item.review_status} />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Panel>
          </div>

          {/* Zone C: Right-Hand Staged Release & Characteristic Context Drawer (380px) */}
          <aside className="w-full shrink-0 space-y-4 xl:sticky xl:top-6 xl:w-[380px]">
            {/* Staged Write-Back & FAIR Export Card */}
            <Panel className="space-y-3.5 p-4">
              <div className="flex items-center justify-between gap-2">
                <Provenance>AS9102 / AIAG PPAP</Provenance>
                <CopyButton value={planSummaryText} label="Copy summary" />
              </div>

              <div>
                <p className="text-sm font-semibold text-slate-900">
                  {plan.drawing.part_number ?? plan.drawing.original_filename}
                  {plan.drawing.drawing_rev ? ` · Rev ${plan.drawing.drawing_rev}` : ""}
                </p>
                <p className="mt-0.5 text-xs text-slate-500">{plan.drawing.title ?? plan.drawing.original_filename}</p>
              </div>

              {!plan.flags_cleared ? (
                <Callout tone="warn" title="Release gated by open flags">
                  <p>
                    {plan.pending_review_count} pending and {plan.rejected_count} rejected characteristic
                    {plan.pending_review_count + plan.rejected_count === 1 ? "" : "s"} must be resolved before release.
                  </p>
                  <Link
                    className="mt-2 inline-block font-semibold text-amber-900 underline"
                    to="/review"
                  >
                    Open review queue →
                  </Link>
                </Callout>
              ) : plan.released ? (
                <Callout tone="good" title="Control plan released">
                  Signed off{plan.released_by ? ` by ${plan.released_by}` : ""}. Excel ICP and AS9102 FAIR PDF exports are unlocked.
                </Callout>
              ) : (
                <Callout tone="info" title="Staged for control plan write-back">
                  All {plan.items.length} characteristics cleared review. Confirm sign-off to release to shop floor kiosks and unlock FAIR export.
                </Callout>
              )}

              <div className="flex flex-col gap-2 pt-1">
                <Button
                  className="w-full"
                  disabled={!plan.flags_cleared || plan.released || releasing}
                  onClick={() => void confirmRelease()}
                >
                  <Check size={14} strokeWidth={2.2} aria-hidden="true" />
                  <span>{plan.released ? "Approved & Released" : releasing ? "Approving…" : "Approve Control Plan"}</span>
                </Button>
                <div className="grid grid-cols-2 gap-2">
                  <Button variant="secondary" disabled={!plan.export_ready} onClick={() => void download("pdf")}>
                    <Download size={13} aria-hidden="true" />
                    <span>Export FAIR</span>
                  </Button>
                  <Button variant="secondary" disabled={!plan.export_ready} onClick={() => void download("xlsx")}>
                    <FileSpreadsheet size={13} aria-hidden="true" />
                    <span>Export Excel</span>
                  </Button>
                </div>
              </div>
            </Panel>

            {/* Selected Characteristic Context Card */}
            {selectedItem ? (
              <div key={selectedItem.id} className="t-panel-swap space-y-4">
                <Panel className="space-y-3 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <Provenance>{`FROM BALLOONED DWG · ITEM #${selectedItem.item_number}`}</Provenance>
                    <ReviewBadge status={selectedItem.review_status} />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{selectedItem.characteristic}</p>
                    <p className="mt-1 font-mono-num text-xs text-slate-600">
                      {selectedItem.nominal ?? "—"} {selectedItem.unit} · {selectedItem.tolerance_display}
                    </p>
                  </div>
                  <MetaGrid
                    items={[
                      { label: "Sheet", value: displaySheet(selectedItem.sheet) },
                      { label: "CTQ", value: selectedItem.is_ctq ? "Critical" : "Standard", accent: selectedItem.is_ctq },
                      { label: "GD&T", value: selectedItem.gdnt_display || "—" },
                      { label: "MMC", value: selectedItem.material_condition ?? "RFS / —" },
                      { label: "Sample size", value: selectedItem.sample_size },
                      { label: "Frequency", value: selectedItem.sample_frequency },
                    ]}
                  />
                  <div className="border-t border-slate-100 pt-3">
                    <MicroLabel>Reaction plan</MicroLabel>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">{selectedItem.reaction_plan}</p>
                  </div>
                </Panel>

                <Callout
                  tone={selectedItem.findings.some((f) => f.result === "fail") ? "warn" : "good"}
                  title="AI Inspection Gauge Recommendation"
                >
                  <p className="font-semibold">{selectedItem.method_gage}</p>
                  {selectedItem.match_rationale ? <p className="mt-1">{selectedItem.match_rationale}</p> : null}
                </Callout>
              </div>
            ) : null}
          </aside>
        </div>
      ) : null}
    </div>
  );
}
