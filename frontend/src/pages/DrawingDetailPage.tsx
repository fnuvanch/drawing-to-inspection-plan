import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../api";
import { Badge, ReviewBadge, RuleBadge } from "../components/StatusBadge";
import {
  Alert,
  Balloon,
  Button,
  Callout,
  ConfidenceField,
  EmptyState,
  Field,
  MetaGrid,
  MicroLabel,
  PageHeader,
  Panel,
  Provenance,
  SectionHead,
  Skeleton,
  TextInput,
} from "../components/ui";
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
  onSave: () => void;
}) {
  const flags = item?.findings.filter((finding) => finding.result !== "pass") ?? [];
  return (
    <div className="space-y-4">
      <Panel className="overflow-hidden">
        <div className="px-4 py-3">
          <MicroLabel>Sheet evidence</MicroLabel>
        </div>
        {preview ? (
          <img src={preview} alt={`Sheet ${feature.sheet ?? 1}`} className="max-h-[220px] w-full bg-canvas object-contain" />
        ) : (
          <div className="flex h-28 items-center justify-center bg-canvas text-sm text-muted">Preview unavailable</div>
        )}
        <div className="px-4 py-3">
          <Provenance>FROM THE DRAWING</Provenance>
        </div>
      </Panel>
      <Panel className="p-4">
        <MicroLabel>Extracted field</MicroLabel>
        {editing ? (
          <div className="mt-3 space-y-2">
            <Field label="Characteristic">
              <TextInput value={draft} onChange={(event) => onDraft(event.target.value)} />
            </Field>
            <Button onClick={onSave}>Save edit</Button>
          </div>
        ) : (
          <p className="mt-2 text-sm font-medium text-ink">{feature.characteristic}</p>
        )}
        <p className="mt-2 font-mono text-sm tabular text-secondary">
          {feature.nominal ?? "—"} {feature.unit}
        </p>
        <div className="mt-3">
          <ConfidenceField
            confidence={feature.confidence}
            accepted={feature.confidence >= 0.99}
            onAccept={onAccept}
            onEdit={onEdit}
          />
        </div>
        <div className="mt-4">
          <MetaGrid
            items={[
              { label: "Sheet", value: displaySheet(feature.sheet) },
              { label: "CTQ", value: feature.is_ctq ? "Yes" : "No", accent: feature.is_ctq },
              { label: "MMC", value: feature.material_condition ?? "—" },
              { label: "Gage", value: item?.selected_gage?.gage_id ?? item?.method_gage ?? "—" },
              { label: "Confidence", value: `${Math.round(feature.confidence * 100)}%` },
              { label: "Units", value: feature.unit },
            ]}
          />
        </div>
      </Panel>
      {item ? (
        <Panel className="p-4">
          <MicroLabel>Gage match</MicroLabel>
          <p className="mt-2 text-sm">{item.method_gage}</p>
          <p className="mt-1 text-sm text-secondary">{item.match_rationale}</p>
          <Provenance>FROM GAGE CRIB</Provenance>
        </Panel>
      ) : null}
      {flags.length > 0 ? (
        <Panel className="p-4">
          <MicroLabel>Rule findings</MicroLabel>
          <ul className="mt-3 space-y-2 text-sm">
            {flags.map((finding) => (
              <li key={finding.id} className="flex flex-wrap gap-2">
                <RuleBadge result={finding.result} />
                <span>{finding.message}</span>
              </li>
            ))}
          </ul>
          <Provenance>FROM RULE ENGINE</Provenance>
        </Panel>
      ) : (
        <Callout tone="good">No review flags on this characteristic. Auto-approved items still wait for plan release.</Callout>
      )}
      {item ? (
        <div className="flex items-center justify-between">
          <ReviewBadge status={item.review_status} />
          {item.review_status === "pending_review" ? (
            <Link to="/review" className="text-sm text-accent hover:underline">
              Open review queue
            </Link>
          ) : null}
        </div>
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

  async function load() {
    setLoading(true);
    try {
      const detail = await api.drawing(drawingId);
      setDrawing(detail);
      setSelectedFeatureId((current) => current ?? detail.features[0]?.id ?? null);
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

  const selectedFeature = useMemo(
    () => drawing?.features.find((feature) => feature.id === selectedFeatureId) ?? drawing?.features[0] ?? null,
    [drawing, selectedFeatureId],
  );
  const selectedItem = plan?.items.find((item) => item.feature_id === selectedFeature?.id);

  async function acceptFeature() {
    if (!selectedFeature) return;
    try {
      await api.patchFeature(drawingId, selectedFeature.id, { accept: true });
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
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save edit");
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
  if (error && !drawing) {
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
  const mobileDrawer = selectedFeature ? (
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
      onSave={() => void saveEdit()}
    />
  ) : null;

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
    <div className="space-y-6">
      <PageHeader
        title={`${drawing.part_number ?? "Unprocessed drawing"} ${drawing.drawing_rev ? `Rev ${drawing.drawing_rev}` : ""}`}
        description={`${drawing.title ?? drawing.original_filename} · ${drawing.page_count} sheet${drawing.page_count === 1 ? "" : "s"} · ${drawing.pending_review_count} flags waiting`}
        secondary={
          <Link to={`/plans/${drawing.id}`}>
            <Button variant="secondary">Control plan</Button>
          </Link>
        }
        primary={
          <Button onClick={() => void process()} disabled={busy}>
            {busy ? "Processing" : "Re-process"}
          </Button>
        }
      />
      <p className="font-mono text-xs text-muted">{drawing.original_filename}</p>
      {error ? <Alert tone="error">{error}</Alert> : null}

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
        <SectionHead title="Extracted features" hint="Confidence flagged · from the drawing" />
        {drawing.features.length === 0 ? (
          <p className="px-5 py-6 text-sm text-secondary">No extraction yet. Process the drawing to populate characteristics</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[960px] text-left text-sm">
              <thead className="border-b border-line bg-raised">
                <tr>
                  <th className="micro px-4 py-3">Item</th>
                  <th className="micro px-3 py-3">Sheet</th>
                  <th className="micro px-3 py-3">Characteristic</th>
                  <th className="micro px-3 py-3">Nominal</th>
                  <th className="micro px-3 py-3">Tol + / −</th>
                  <th className="micro px-3 py-3">GD&T</th>
                  <th className="micro px-3 py-3">MMC</th>
                  <th className="micro px-3 py-3">CTQ</th>
                  <th className="micro px-3 py-3">Confidence</th>
                  <th className="micro px-3 py-3">Gage</th>
                  <th className="micro px-4 py-3">Review</th>
                </tr>
              </thead>
              <tbody>
                {drawing.features.map((feature, index) => {
                  const item = plan?.items.find((row) => row.feature_id === feature.id);
                  const active = selectedFeature?.id === feature.id;
                  return (
                    <tr
                      key={feature.id}
                      onClick={() => {
                        setSelectedFeatureId(feature.id);
                        setEditing(false);
                      }}
                      className={`cursor-pointer border-b border-line align-top last:border-0 ${
                        active ? "border-l-4 border-l-accent bg-accent-soft/60" : "hover:bg-raised"
                      }`}
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <Balloon n={item?.item_number ?? index + 1} />
                          <span className="font-mono text-xs text-muted">{feature.feature_key}</span>
                        </div>
                      </td>
                      <td className="px-3 py-3 font-mono tabular">{displaySheet(feature.sheet)}</td>
                      <td className="px-3 py-3">
                        {feature.characteristic}
                        {feature.is_reference ? " (REF)" : ""}
                        {feature.thread_internal === true ? " · plug" : ""}
                        {feature.thread_internal === false ? " · ring" : ""}
                        {feature.angle_method ? ` · ${feature.angle_method}` : ""}
                        <div className="mt-1">
                          <ConfidenceField
                            confidence={feature.confidence}
                            accepted={feature.confidence >= 0.99}
                            onAccept={() => {
                              setSelectedFeatureId(feature.id);
                              void api.patchFeature(drawingId, feature.id, { accept: true }).then(() => load());
                            }}
                            onEdit={() => {
                              setSelectedFeatureId(feature.id);
                              setDraft(feature.characteristic);
                              setEditing(true);
                            }}
                          />
                        </div>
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
                      <td className={`px-3 py-3 font-mono tabular ${feature.confidence < 0.75 ? "font-medium text-warn" : ""}`}>
                        {Math.round(feature.confidence * 100)}%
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
      {mobileDrawer ? <aside className="xl:sticky xl:top-6">{mobileDrawer}</aside> : null}
    </div>
  );
}
