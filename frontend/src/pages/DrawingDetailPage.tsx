import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { FileSpreadsheet, RefreshCw } from "lucide-react";
import { api } from "../api";
import { REFRESH_EVENT } from "../components/Layout";
import { PlainEnglishBar } from "../components/PlainEnglishBar";
import { Badge, ReviewBadge, RuleBadge } from "../components/StatusBadge";
import {
  Alert,
  Balloon,
  Button,
  Callout,
  ConfidenceField,
  CopyButton,
  EmptyState,
  Field,
  KpiStrip,
  MetaGrid,
  MicroLabel,
  PageHeader,
  Panel,
  Provenance,
  SectionHead,
  Skeleton,
  TextInput,
} from "../components/ui";
import type { ParsedView } from "../plainEnglish";
import type { ControlPlan, ControlPlanItem, DrawingDetail, ExtractedFeature } from "../types";
import { displaySheet } from "../types";

function FeatureDrawer({
  feature,
  item,
  preview,
  editing,
  draft,
  onDraft,
  onAccept,
  onEdit,
  onCancelEdit,
  onSave,
}: {
  feature: ExtractedFeature;
  item: ControlPlanItem | undefined;
  preview: string | null;
  editing: boolean;
  draft: string;
  onDraft: (value: string) => void;
  onAccept: () => void;
  onEdit: () => void;
  onCancelEdit: () => void;
  onSave: () => void;
}) {
  const flags = item?.findings.filter((finding) => finding.result !== "pass") ?? [];
  const hasFail = flags.some((finding) => finding.result === "fail");

  return (
    <div key={feature.id} className="t-panel-swap space-y-4">
      {/* Sheet Evidence Card — uncropped object-contain */}
      <Panel className="overflow-hidden">
        <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
          <Provenance>{`FROM BALLOONED DWG · SHEET ${displaySheet(feature.sheet)}`}</Provenance>
          <span className="font-mono-num text-[11px] font-semibold text-slate-500">{feature.feature_key}</span>
        </div>
        <div className="bg-slate-50 p-3">
          {preview ? (
            <img
              src={preview}
              alt={`Sheet ${displaySheet(feature.sheet)}`}
              className="mx-auto max-h-[210px] w-full rounded-lg border border-slate-200 bg-white object-contain"
            />
          ) : (
            <div className="flex h-28 items-center justify-center rounded-lg border border-slate-200 bg-white text-xs text-slate-400">
              Preview unavailable
            </div>
          )}
        </div>
      </Panel>

      {/* Confidence-Flagged Extraction Card */}
      <Panel className="space-y-3 p-4">
        <div className="flex items-center justify-between gap-2">
          <Provenance>AS9102 / AIAG PPAP</Provenance>
          <CopyButton
            value={`${feature.characteristic}: ${feature.nominal ?? "—"} ${feature.unit} (${feature.gdnt_symbol ?? "size"})`}
            label="Copy spec"
          />
        </div>

        {editing ? (
          <div className="t-drawer-in space-y-2.5 border-t border-slate-100 pt-2">
            <Field label="Characteristic description">
              <TextInput value={draft} onChange={(event) => onDraft(event.target.value)} />
            </Field>
            <div className="flex items-center gap-2">
              <Button size="sm" onClick={onSave}>
                Save & verify
              </Button>
              <Button size="sm" variant="secondary" onClick={onCancelEdit}>
                Cancel
              </Button>
            </div>
          </div>
        ) : (
          <div>
            <p className="text-sm font-semibold text-slate-900">{feature.characteristic}</p>
            <p className="mt-1 font-mono-num text-xs text-slate-600">
              Nominal {feature.nominal ?? "—"} {feature.unit}
              {feature.is_reference
                ? " · (REF)"
                : feature.tolerance_plus !== null || feature.tolerance_minus !== null
                  ? ` · +${feature.tolerance_plus ?? "—"} / ${feature.tolerance_minus ?? "—"}`
                  : ""}
              {feature.gdnt_symbol ? ` · ${feature.gdnt_symbol} ${feature.gdnt_value ?? ""}` : ""}
            </p>
          </div>
        )}

        <ConfidenceField
          confidence={feature.confidence}
          accepted={feature.confidence >= 0.99}
          onAccept={onAccept}
          onEdit={onEdit}
        />

        <MetaGrid
          items={[
            { label: "Sheet", value: displaySheet(feature.sheet) },
            { label: "CTQ", value: feature.is_ctq ? "Critical" : "Standard", accent: feature.is_ctq },
            { label: "Material cond.", value: feature.material_condition ?? "RFS / —" },
            { label: "Datums", value: feature.datums?.length ? feature.datums.join(" | ") : "—" },
            { label: "Gage asset", value: item?.selected_gage?.gage_id ?? item?.method_gage ?? "—" },
            { label: "Units", value: feature.unit },
          ]}
        />
      </Panel>

      {/* AI Inspection Gauge Recommendation Callout */}
      {item ? (
        <Callout
          tone={hasFail ? "warn" : "good"}
          title={hasFail ? "AI Inspection Gauge Advisory" : "AI Inspection Gauge Recommendation"}
        >
          <p className="font-semibold">{item.method_gage}</p>
          {item.match_rationale ? <p className="mt-1">{item.match_rationale}</p> : null}
          <p className="mt-2 font-mono-num text-[10px] uppercase tracking-wider opacity-75">FROM GAGE CRIB · 10:1 CHECK</p>
        </Callout>
      ) : null}

      {/* Rule Findings Card */}
      {flags.length > 0 ? (
        <Panel className="p-4">
          <div className="flex items-center justify-between gap-2 pb-2">
            <MicroLabel>Rule findings</MicroLabel>
            <Provenance>18-RULE ENGINE</Provenance>
          </div>
          <ul className="divide-y divide-slate-100 text-xs">
            {flags.map((finding) => (
              <li key={finding.id} className="flex items-start gap-2 py-2 first:pt-1 last:pb-0">
                <RuleBadge result={finding.result} />
                <div className="min-w-0 flex-1">
                  <p className="font-mono-num text-[11px] font-semibold text-slate-700">{finding.rule_id}</p>
                  <p className="mt-0.5 leading-relaxed text-slate-600">{finding.message}</p>
                </div>
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}

      {/* Staged Handoff */}
      {item ? (
        <Panel className="flex items-center justify-between gap-3 p-4">
          <div>
            <MicroLabel>Review state</MicroLabel>
            <div className="mt-1.5">
              <ReviewBadge status={item.review_status} />
            </div>
          </div>
          {item.review_status === "pending_review" ? (
            <Link to="/review">
              <Button size="sm">Resolve in queue</Button>
            </Link>
          ) : (
            <Link to={`/plans/${feature.drawing_id}`}>
              <Button size="sm" variant="secondary">
                View in plan
              </Button>
            </Link>
          )}
        </Panel>
      ) : null}
    </div>
  );
}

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
  const [selectedFeatureId, setSelectedFeatureId] = useState<number | null>(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [parsed, setParsed] = useState<ParsedView | null>(null);

  async function load() {
    setLoading(true);
    try {
      const detail = await api.drawing(drawingId);
      setDrawing(detail);
      setSelectedFeatureId((current) =>
        current && detail.features.some((row) => row.id === current) ? current : (detail.features[0]?.id ?? null),
      );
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
      window.dispatchEvent(new CustomEvent(REFRESH_EVENT));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Process failed");
    } finally {
      setBusy(false);
    }
  }

  const visibleFeatures = useMemo(() => {
    if (!drawing) return [];
    return drawing.features.filter((feature) => {
      if (!parsed) return true;
      const item = plan?.items.find((row) => row.feature_id === feature.id);
      const haystack = `${feature.characteristic} ${feature.feature_key} ${feature.gdnt_symbol ?? ""} ${item?.method_gage ?? ""}`.toLowerCase();
      if (parsed.ctq && !feature.is_ctq) return false;
      if (parsed.gdt && !feature.gdnt_symbol) return false;
      if (parsed.lowConfidence && feature.confidence >= 0.75) return false;
      if (parsed.sheet !== null && (feature.sheet ?? 1) !== parsed.sheet) return false;
      if (parsed.search && !haystack.includes(parsed.search)) return false;
      if (parsed.rule && !item?.findings.some((finding) => finding.rule_id === parsed.rule)) return false;
      if (parsed.status === "pending" && item?.review_status !== "pending_review") return false;
      if (parsed.status === "approved" && item?.review_status !== "approved" && item?.review_status !== "auto_approved") return false;
      if (parsed.status === "rejected" && item?.review_status !== "rejected") return false;
      return true;
    });
  }, [drawing, parsed, plan]);

  const selectedFeature = useMemo(
    () => visibleFeatures.find((feature) => feature.id === selectedFeatureId) ?? visibleFeatures[0] ?? null,
    [visibleFeatures, selectedFeatureId],
  );
  const selectedItem = plan?.items.find((item) => item.feature_id === selectedFeature?.id);

  async function acceptFeature(featureId?: number) {
    const targetId = featureId ?? selectedFeature?.id;
    if (!targetId) return;
    try {
      await api.patchFeature(drawingId, targetId, { accept: true });
      window.dispatchEvent(new CustomEvent(REFRESH_EVENT));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not accept extraction");
    }
  }

  async function saveEdit() {
    if (!selectedFeature) return;
    try {
      await api.patchFeature(drawingId, selectedFeature.id, { characteristic: draft, accept: true });
      setEditing(false);
      window.dispatchEvent(new CustomEvent(REFRESH_EVENT));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save edit");
    }
  }

  if (loading) {
    return (
      <div className="space-y-5">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-[380px] w-full" />
        <Skeleton className="h-56 w-full" />
      </div>
    );
  }
  if (error && !drawing) {
    return (
      <div className="space-y-4">
        <Alert tone="error">{error}</Alert>
        <Button variant="secondary" onClick={() => void load()}>
          Retry loading drawing
        </Button>
      </div>
    );
  }
  if (!drawing) {
    return <EmptyState title="Drawing not found" body="Return to the shop desk and select an indexed engineering print." />;
  }

  const flaggedItems = plan?.items.filter((item) => item.findings.some((finding) => finding.result !== "pass")) ?? [];
  const ctqCount = drawing.features.filter((feature) => feature.is_ctq).length;
  const avgConfidence =
    drawing.features.length > 0
      ? Math.round((drawing.features.reduce((sum, f) => sum + f.confidence, 0) / drawing.features.length) * 100)
      : 0;

  return (
    <div className="space-y-5">
      <PageHeader
        title={`${drawing.part_number ?? "Unprocessed print"} ${drawing.drawing_rev ? `Rev ${drawing.drawing_rev}` : ""}`}
        description={`${drawing.title ?? drawing.original_filename} · ${drawing.page_count} sheet${drawing.page_count === 1 ? "" : "s"} · ${drawing.pending_review_count} flags open`}
        secondary={
          <Link to={`/plans/${drawing.id}`}>
            <Button variant="secondary">
              <FileSpreadsheet size={14} aria-hidden="true" />
              <span>Control plan</span>
            </Button>
          </Link>
        }
        primary={
          <Button onClick={() => void process()} disabled={busy}>
            <RefreshCw size={14} className={busy ? "animate-spin" : ""} aria-hidden="true" />
            <span>{busy ? "Processing…" : "Re-process print"}</span>
          </Button>
        }
      />

      {error ? <Alert tone="error">{error}</Alert> : null}
      {drawing.vision_fallback ? <Alert tone="warn">Vision fallback: {drawing.vision_fallback_reason}</Alert> : null}

      <div className="flex flex-col gap-6 xl:flex-row xl:items-start">
        {/* Zone B: Center Workspace */}
        <div className="min-w-0 flex-1 space-y-5">
          <KpiStrip
            items={[
              { label: "Ballooned dims", value: String(drawing.features.length), note: drawing.original_filename },
              { label: "CTQ callouts", value: String(ctqCount), note: "100% inspection required" },
              { label: "Open flags", value: String(drawing.pending_review_count), note: "Blocked until engineer review" },
              { label: "Avg confidence", value: `${avgConfidence}%`, note: "OCR / GD&T extraction score" },
            ]}
          />

          {/* Drawing Sheet Preview — strictly object-contain */}
          {previews.length > 0 ? (
            <Panel className="overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">Rasterized drawing sheets</h2>
                  <Provenance>{`FROM BALLOONED DWG · SHEET ${page} OF ${previews.length}`}</Provenance>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {previews.map((_, index) => (
                    <button
                      key={index}
                      type="button"
                      aria-pressed={page === index + 1}
                      onClick={() => setPage(index + 1)}
                      className={`t-press t-focus h-8 cursor-pointer rounded-lg px-3 text-xs font-medium ${
                        page === index + 1
                          ? "bg-[var(--brand,#D97706)] text-white"
                          : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                      }`}
                    >
                      Sheet {index + 1}
                    </button>
                  ))}
                  <button
                    type="button"
                    aria-pressed={zoom}
                    onClick={() => setZoom((value) => !value)}
                    className="t-press t-focus h-8 cursor-pointer rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 hover:bg-slate-50"
                  >
                    {zoom ? "Fit sheet" : "Enlarge 140%"}
                  </button>
                </div>
              </div>
              <div className={`bg-slate-50 p-4 ${zoom ? "overflow-auto" : ""}`}>
                <img
                  src={previews[page - 1]}
                  alt={`Sheet ${page} of ${drawing.original_filename}`}
                  className={`mx-auto rounded-lg border border-slate-200 bg-white object-contain ${
                    zoom ? "max-h-none w-[140%] max-w-none" : "max-h-[600px] w-full"
                  }`}
                />
              </div>
              {previews.length > 1 ? (
                <div className="flex gap-2 overflow-x-auto border-t border-slate-200 bg-white px-4 py-3">
                  {previews.map((url, index) => (
                    <button
                      key={url}
                      type="button"
                      aria-pressed={page === index + 1}
                      onClick={() => setPage(index + 1)}
                      className={`t-press t-focus shrink-0 cursor-pointer overflow-hidden rounded-lg border bg-slate-50 p-1 ${
                        page === index + 1
                          ? "border-[var(--brand,#D97706)] ring-1 ring-[var(--brand,#D97706)]"
                          : "border-slate-200 hover:border-slate-300"
                      }`}
                    >
                      <img src={url} alt={`Sheet ${index + 1} thumbnail`} className="h-14 w-24 bg-white object-contain" />
                    </button>
                  ))}
                </div>
              ) : null}
            </Panel>
          ) : (
            <EmptyState title="No sheet preview" body="Process the print to rasterize each drawing sheet." />
          )}

          <PlainEnglishBar
            value={parsed}
            onApply={setParsed}
            suggestions={["CTQ", "GD&T", "Low confidence", "Sheet 2", "Pending"]}
            placeholder='Filter ballooned dimensions: "CTQ", "GD&T", "low confidence", "sheet 2"'
          />

          {/* Ballooned Characteristics Master Table */}
          <Panel className="overflow-hidden">
            <SectionHead
              title="Ballooned characteristics"
              hint="Click a row to inspect tolerances & gage match"
              right={<span className="font-mono-num text-[11px] text-slate-500">{visibleFeatures.length} shown</span>}
            />
            {drawing.features.length === 0 ? (
              <p className="px-5 py-6 text-sm text-slate-600">No extraction yet. Process the print to populate characteristics.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[900px] text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50/80">
                    <tr>
                      <th className="micro-label px-4 py-2.5">Balloon</th>
                      <th className="micro-label px-3 py-2.5">Sheet</th>
                      <th className="micro-label px-3 py-2.5">Characteristic</th>
                      <th className="micro-label px-3 py-2.5">Nominal</th>
                      <th className="micro-label px-3 py-2.5">Tol + / −</th>
                      <th className="micro-label px-3 py-2.5">GD&T</th>
                      <th className="micro-label px-3 py-2.5">CTQ</th>
                      <th className="micro-label px-3 py-2.5">Gage</th>
                      <th className="micro-label px-4 py-2.5">Review</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {visibleFeatures.map((feature, index) => {
                      const item = plan?.items.find((row) => row.feature_id === feature.id);
                      const active = selectedFeature?.id === feature.id;
                      return (
                        <tr
                          key={feature.id}
                          aria-selected={active}
                          onClick={() => {
                            setSelectedFeatureId(feature.id);
                            setEditing(false);
                          }}
                          className={`t-focus cursor-pointer align-top transition-colors ${
                            active
                              ? "border-l-[3px] border-l-[var(--brand,#D97706)] bg-[var(--brand-soft,#FEF3C7)]/40"
                              : "border-l-[3px] border-l-transparent hover:bg-slate-50"
                          }`}
                        >
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2">
                              <Balloon n={item?.item_number ?? index + 1} active={active} />
                              <span className="font-mono-num text-[11px] text-slate-400">{feature.feature_key}</span>
                            </div>
                          </td>
                          <td className="px-3 py-3 font-mono-num text-xs text-slate-600">{displaySheet(feature.sheet)}</td>
                          <td className="px-3 py-3">
                            <p className="font-medium text-slate-900">
                              {feature.characteristic}
                              {feature.is_reference ? " (REF)" : ""}
                              {feature.thread_internal === true ? " · plug" : ""}
                              {feature.thread_internal === false ? " · ring" : ""}
                              {feature.angle_method ? ` · ${feature.angle_method}` : ""}
                            </p>
                            <div className="mt-1.5">
                              <ConfidenceField
                                confidence={feature.confidence}
                                accepted={feature.confidence >= 0.99}
                                onAccept={() => {
                                  setSelectedFeatureId(feature.id);
                                  void acceptFeature(feature.id);
                                }}
                                onEdit={() => {
                                  setSelectedFeatureId(feature.id);
                                  setDraft(feature.characteristic);
                                  setEditing(true);
                                }}
                              />
                            </div>
                          </td>
                          <td className="px-3 py-3 font-mono-num text-xs text-slate-800">
                            {feature.nominal ?? "—"} {feature.unit}
                          </td>
                          <td className="px-3 py-3 font-mono-num text-xs text-slate-600">
                            {feature.is_reference
                              ? "REF"
                              : `${feature.tolerance_plus ?? "—"} / ${feature.tolerance_minus ?? "—"}`}
                          </td>
                          <td className="px-3 py-3 font-mono-num text-xs text-slate-700">
                            {feature.gdnt_symbol ? `${feature.gdnt_symbol} ${feature.gdnt_value ?? ""}` : "—"}
                            {feature.material_condition ? ` (${feature.material_condition})` : ""}
                          </td>
                          <td className="px-3 py-3">{feature.is_ctq ? <Badge tone="ctq">CTQ</Badge> : "—"}</td>
                          <td className="px-3 py-3 text-xs text-slate-700">{item?.method_gage ?? "—"}</td>
                          <td className="px-4 py-3">{item ? <ReviewBadge status={item.review_status} /> : "—"}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>

          {/* Flattened Rule Findings Summary */}
          {plan && flaggedItems.length > 0 ? (
            <Panel className="overflow-hidden">
              <SectionHead title="Active rule findings" hint="FROM 18-RULE ENGINE" />
              <div className="divide-y divide-slate-200">
                {flaggedItems.map((item) => {
                  const flags = item.findings.filter((finding) => finding.result !== "pass");
                  return (
                    <div key={item.id} className="px-4 py-3.5 sm:px-5">
                      <div className="flex flex-wrap items-center gap-2">
                        <Balloon n={item.item_number} />
                        <span className="text-sm font-semibold text-slate-900">
                          {item.sheet ? `Sheet ${item.sheet} · ` : ""}
                          {item.characteristic}
                        </span>
                        <ReviewBadge status={item.review_status} />
                      </div>
                      <ul className="mt-2.5 space-y-1.5 text-xs">
                        {flags.map((finding) => (
                          <li key={finding.id} className="flex flex-wrap items-center gap-2 text-slate-600">
                            <RuleBadge result={finding.result} />
                            <span className="font-mono-num text-[11px] font-semibold text-slate-700">{finding.rule_id}</span>
                            <span>{finding.message}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  );
                })}
              </div>
            </Panel>
          ) : null}
        </div>

        {/* Zone C: Right-Hand Context & Action Drawer (380px) */}
        {selectedFeature ? (
          <aside className="w-full shrink-0 xl:sticky xl:top-6 xl:w-[380px]">
            <FeatureDrawer
              feature={selectedFeature}
              item={selectedItem}
              preview={previews[(selectedFeature.sheet ?? page) - 1] ?? previews[0] ?? null}
              editing={editing}
              draft={draft}
              onDraft={setDraft}
              onAccept={() => void acceptFeature()}
              onEdit={() => {
                setDraft(selectedFeature.characteristic);
                setEditing(true);
              }}
              onCancelEdit={() => setEditing(false)}
              onSave={() => void saveEdit()}
            />
          </aside>
        ) : null}
      </div>
    </div>
  );
}
