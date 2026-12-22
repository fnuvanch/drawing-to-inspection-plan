import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, RefreshCw, Upload } from "lucide-react";
import { api } from "../api";
import { REFRESH_EVENT } from "../components/Layout";
import { PipelineSchematic } from "../components/PipelineSchematic";
import { PlainEnglishBar } from "../components/PlainEnglishBar";
import { Badge, DrawingStatusBadge } from "../components/StatusBadge";
import {
  Alert,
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
  Skeleton,
  TextInput,
} from "../components/ui";
import type { ParsedView } from "../plainEnglish";
import type { Drawing, Gage, Health, ReviewQueueItem } from "../types";
import { drawingStatusLabel } from "../types";

function safeStatus(status: string): string {
  try {
    return drawingStatusLabel(status);
  } catch {
    return status;
  }
}

function matchesDrawing(drawing: Drawing, parsed: ParsedView | null, search: string, queueByDrawing: Map<number, ReviewQueueItem[]>): boolean {
  const haystack = `${drawing.part_number ?? ""} ${drawing.original_filename} ${drawing.title ?? ""}`.toLowerCase();
  if (search && !haystack.includes(search.toLowerCase())) return false;
  if (!parsed) return true;
  if (parsed.nist && !haystack.includes("nist")) return false;
  if (parsed.drawing && !haystack.includes(parsed.drawing.toLowerCase())) return false;
  if (parsed.search && !haystack.includes(parsed.search)) return false;
  if (parsed.sheet && drawing.page_count < parsed.sheet) return false;
  const drawingFlags = queueByDrawing.get(drawing.id) ?? [];
  if (parsed.ctq && !drawingFlags.some((item) => item.is_ctq) && drawing.feature_count === 0) return false;
  if (parsed.gdt && !drawingFlags.some((item) => item.gdnt_display && item.gdnt_display !== "—")) {
    if (drawing.feature_count === 0) return false;
  }
  if (parsed.lowConfidence && !drawingFlags.some((item) => item.confidence < 0.75) && drawing.pending_review_count === 0) return false;
  if (parsed.rule && !drawingFlags.some((item) => item.findings.some((finding) => finding.rule_id === parsed.rule))) return false;
  switch (parsed.status) {
    case "all":
      break;
    case "pending":
      if (drawing.pending_review_count === 0) return false;
      break;
    case "approved":
      if (drawing.status !== "approved") return false;
      break;
    case "rejected":
      if (drawing.status !== "rejected") return false;
      break;
    default: {
      const _exhaustive: never = parsed.status;
      return _exhaustive;
    }
  }
  return true;
}

export default function DashboardPage() {
  const [drawings, setDrawings] = useState<Drawing[]>([]);
  const [queue, setQueue] = useState<ReviewQueueItem[]>([]);
  const [gages, setGages] = useState<Gage[]>([]);
  const [health, setHealth] = useState<Health | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [parsed, setParsed] = useState<ParsedView | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [reprocessing, setReprocessing] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    Promise.all([api.drawings(), api.reviewQueue(), api.health(), api.gages()])
      .then(([d, q, h, g]) => {
        setDrawings(d);
        setQueue(q);
        setHealth(h);
        setGages(g);
        setSelectedId((current) => (current && d.some((row) => row.id === current) ? current : (d[0]?.id ?? null)));
        setError(null);
      })
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const queueByDrawing = useMemo(() => {
    const map = new Map<number, ReviewQueueItem[]>();
    for (const item of queue) {
      const list = map.get(item.drawing_id) ?? [];
      list.push(item);
      map.set(item.drawing_id, list);
    }
    return map;
  }, [queue]);

  const visible = useMemo(() => {
    const rows = drawings.filter((drawing) => matchesDrawing(drawing, parsed, search, queueByDrawing));
    const sorted = parsed?.sortFlagsDesc
      ? [...rows].sort((a, b) => b.pending_review_count - a.pending_review_count)
      : rows;
    if (parsed?.groupBy === "status") {
      return [...sorted].sort((a, b) => a.status.localeCompare(b.status));
    }
    if (parsed?.groupBy === "drawing") {
      return [...sorted].sort((a, b) => (a.part_number ?? a.original_filename).localeCompare(b.part_number ?? b.original_filename));
    }
    return sorted;
  }, [drawings, parsed, search, queueByDrawing]);

  const selectedDrawing = useMemo(
    () => visible.find((row) => row.id === selectedId) ?? visible[0] ?? null,
    [visible, selectedId],
  );

  useEffect(() => {
    if (!selectedDrawing) {
      setPreviewUrl((current) => {
        if (current) URL.revokeObjectURL(current);
        return null;
      });
      return;
    }
    let cancelled = false;
    api
      .previewBlob(selectedDrawing.id, 1)
      .then((url) => {
        if (cancelled) {
          URL.revokeObjectURL(url);
          return;
        }
        setPreviewUrl((current) => {
          if (current) URL.revokeObjectURL(current);
          return url;
        });
      })
      .catch(() => {
        if (!cancelled) {
          setPreviewUrl((current) => {
            if (current) URL.revokeObjectURL(current);
            return null;
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [selectedDrawing]);

  const released = drawings.filter((drawing) => drawing.status === "approved" && drawing.plan_item_count > 0).length;
  const overdue = gages.filter((gage) => gage.status === "cal_overdue").length;
  const inReview = drawings.filter((drawing) => drawing.pending_review_count > 0).length;
  const totalFeatures = drawings.reduce((sum, drawing) => sum + (drawing.feature_count || 0), 0);

  const flagCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of queue) {
      for (const finding of item.findings.filter((row) => row.result !== "pass")) {
        counts.set(finding.rule_id, (counts.get(finding.rule_id) ?? 0) + 1);
      }
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
  }, [queue]);
  const maxFlag = Math.max(1, ...flagCounts.map((row) => row[1]));

  const selectedQueueItems = selectedDrawing ? (queueByDrawing.get(selectedDrawing.id) ?? []) : [];
  const topSelectedFlag = selectedQueueItems[0]?.findings.find((finding) => finding.result !== "pass");

  async function reprocessSelected() {
    if (!selectedDrawing) return;
    setReprocessing(true);
    try {
      await api.process(selectedDrawing.id);
      window.dispatchEvent(new CustomEvent(REFRESH_EVENT));
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Re-process failed");
    } finally {
      setReprocessing(false);
    }
  }

  if (loading) {
    return (
      <div className="space-y-5">
        <Skeleton className="h-10 w-64" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
        </div>
        <Skeleton className="h-72 w-full" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-4">
        <Alert tone="error">{error}</Alert>
        <Button variant="secondary" onClick={load}>
          Retry loading desk
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Shop desk"
        description={`${queue.length} open flags · ${inReview} drawings in review · ${released} control plans released`}
        search={
          <TextInput
            className="w-52 sm:w-56"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Filter part or print…"
            aria-label="Search drawings"
          />
        }
        primary={
          <Link to="/upload">
            <Button>
              <Upload size={14} strokeWidth={2} aria-hidden="true" />
              <span>Upload drawing</span>
            </Button>
          </Link>
        }
      />

      <div className="flex flex-col gap-6 xl:flex-row xl:items-start">
        {/* Zone B: Center Workspace */}
        <div className="min-w-0 flex-1 space-y-5">
          <KpiStrip
            items={[
              {
                label: "Drawings in review",
                value: String(inReview),
                note: `${drawings.length} prints indexed`,
              },
              {
                label: "Flags waiting",
                value: String(queue.length),
                note: "Gated before plan release",
              },
              {
                label: "Plans released",
                value: String(released),
                note: `${health?.vision_mode ?? "mock"} vision pipeline`,
              },
              {
                label: "Gages cal-overdue",
                value: String(overdue),
                note: `${gages.length} calibrated assets in crib`,
              },
            ]}
          />

          <PlainEnglishBar
            value={parsed}
            onApply={setParsed}
            suggestions={["Pending flags", "CTQ flags", "NIST prints", "Approved plans", "Sheet 2"]}
          />

          <PipelineSchematic
            drawingCount={drawings.length}
            featureCount={totalFeatures}
            openFlagCount={queue.length}
            releasedCount={released}
          />

          {/* EvilCharts-style crisp SVG hatch + brand gradient bar chart */}
          {flagCounts.length > 0 ? (
            <Panel className="p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">Open flags by metrology rule</h2>
                  <p className="text-xs text-slate-500">Click any rule bar to filter the drawing queue</p>
                </div>
                <Provenance>FROM 18-RULE ENGINE</Provenance>
              </div>
              <div className="space-y-2.5">
                {flagCounts.map(([ruleId, count]) => {
                  const pct = Math.max(8, Math.round((count / maxFlag) * 100));
                  const activeRule = parsed?.rule === ruleId;
                  return (
                    <button
                      key={ruleId}
                      type="button"
                      aria-pressed={activeRule}
                      onClick={() =>
                        setParsed(
                          activeRule
                            ? null
                            : {
                                status: "all",
                                ctq: false,
                                gdt: false,
                                nist: false,
                                calOverdue: false,
                                lowConfidence: false,
                                sheet: null,
                                drawing: null,
                                rule: ruleId,
                                search: null,
                                sortFlagsDesc: true,
                                groupBy: "none",
                                source: "local",
                                note: `Filtered by rule ${ruleId}.`,
                              },
                        )
                      }
                      className={`t-press t-focus grid w-full cursor-pointer grid-cols-[165px_minmax(0,1fr)_36px] items-center gap-3 rounded-lg px-2 py-1 text-left ${
                        activeRule ? "bg-[var(--brand-soft,#FEF3C7)]/60" : "hover:bg-slate-50"
                      }`}
                    >
                      <span className="truncate font-mono-num text-[11px] font-medium text-slate-700">{ruleId}</span>
                      <svg viewBox="0 0 300 12" className="h-3 w-full overflow-hidden rounded-full" aria-hidden="true">
                        <defs>
                          <pattern id={`hatch-${ruleId}`} width="6" height="6" patternTransform="rotate(45 0 0)" patternUnits="userSpaceOnUse">
                            <rect width="6" height="6" fill="#F3F4F6" />
                            <line x1="0" y1="0" x2="0" y2="6" stroke="#E5E7EB" strokeWidth="1.5" />
                          </pattern>
                          <linearGradient id={`grad-${ruleId}`} x1="0" y1="0" x2="1" y2="0">
                            <stop offset="0%" stopColor="var(--brand, #D97706)" stopOpacity="0.82" />
                            <stop offset="100%" stopColor="var(--brand, #D97706)" stopOpacity="1" />
                          </linearGradient>
                        </defs>
                        <rect x="0" y="0" width="300" height="12" rx="6" fill={`url(#hatch-${ruleId})`} />
                        <rect x="0" y="0" width={(pct / 100) * 300} height="12" rx="6" fill={`url(#grad-${ruleId})`} />
                      </svg>
                      <span className="text-right font-mono-num text-xs font-semibold text-slate-900">{count}</span>
                    </button>
                  );
                })}
              </div>
            </Panel>
          ) : null}

          {drawings.length === 0 ? (
            <EmptyState
              title="No drawings indexed"
              body="Upload an engineering print or download a bundled NIST / shop sample to extract ballooned characteristics."
              action={
                <Link to="/upload">
                  <Button>Upload a drawing</Button>
                </Link>
              }
            />
          ) : (
            <Panel className="overflow-hidden">
              <SectionHead
                title="Drawing register"
                hint="Click a row to inspect"
                right={<span className="font-mono-num text-[11px] text-slate-500">{visible.length} shown</span>}
              />
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50/80">
                    <tr>
                      <th className="micro-label px-4 py-2.5">Part / Rev</th>
                      <th className="micro-label hidden px-3 py-2.5 sm:table-cell">Source print</th>
                      <th className="micro-label hidden px-3 py-2.5 md:table-cell">Balloons</th>
                      <th className="micro-label hidden px-3 py-2.5 md:table-cell">Status</th>
                      <th className="micro-label px-3 py-2.5 text-right">Flags</th>
                      <th className="px-4 py-2.5"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {visible.map((drawing) => {
                      const selected = selectedDrawing?.id === drawing.id;
                      return (
                        <tr
                          key={drawing.id}
                          onClick={() => setSelectedId(drawing.id)}
                          aria-selected={selected}
                          tabIndex={0}
                          onKeyDown={(event) => {
                            if (event.key === "Enter" || event.key === " ") {
                              event.preventDefault();
                              setSelectedId(drawing.id);
                            }
                          }}
                          className={`t-focus cursor-pointer transition-colors ${
                            selected
                              ? "border-l-[3px] border-l-[var(--brand,#D97706)] bg-[var(--brand-soft,#FEF3C7)]/40"
                              : "border-l-[3px] border-l-transparent hover:bg-slate-50"
                          }`}
                        >
                          <td className="px-4 py-3">
                            <p className="font-semibold text-slate-900">
                              {drawing.part_number ?? "Unparsed print"}{" "}
                              {drawing.drawing_rev ? (
                                <span className="font-mono-num text-xs font-medium text-slate-500">Rev {drawing.drawing_rev}</span>
                              ) : null}
                            </p>
                            <p className="mt-0.5 text-xs text-slate-500 sm:hidden">{drawing.original_filename}</p>
                          </td>
                          <td className="hidden px-3 py-3 font-mono-num text-xs text-slate-600 sm:table-cell">
                            {drawing.original_filename}
                          </td>
                          <td className="hidden px-3 py-3 font-mono-num text-xs text-slate-700 md:table-cell">
                            {drawing.feature_count}
                          </td>
                          <td className="hidden px-3 py-3 md:table-cell">
                            <DrawingStatusBadge status={drawing.status} label={safeStatus(drawing.status)} />
                          </td>
                          <td
                            className={`px-3 py-3 text-right font-mono-num text-xs font-semibold ${
                              drawing.pending_review_count > 0 ? "text-rose-700" : "text-emerald-700"
                            }`}
                          >
                            {drawing.pending_review_count}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <Link
                              className="t-focus inline-flex items-center gap-1 text-xs font-semibold text-[var(--brand-text,#92400E)] hover:underline"
                              to={`/drawings/${drawing.id}`}
                              onClick={(event) => event.stopPropagation()}
                            >
                              <span>Inspect</span>
                              <ArrowRight size={12} aria-hidden="true" />
                            </Link>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Panel>
          )}
        </div>

        {/* Zone C: Right-Hand Context & Action Drawer (360px) */}
        <aside className="w-full shrink-0 space-y-4 xl:sticky xl:top-6 xl:w-[360px]">
          {selectedDrawing ? (
            <div key={selectedDrawing.id} className="t-panel-swap space-y-4">
              {/* Sheet Preview Card */}
              <Panel className="overflow-hidden">
                <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
                  <div className="min-w-0">
                    <Provenance>FROM BALLOONED DWG</Provenance>
                    <p className="mt-1 truncate text-sm font-semibold text-slate-900">
                      {selectedDrawing.part_number ?? selectedDrawing.original_filename}
                      {selectedDrawing.drawing_rev ? ` · Rev ${selectedDrawing.drawing_rev}` : ""}
                    </p>
                  </div>
                  {selectedDrawing.part_number ? <CopyButton value={selectedDrawing.part_number} label="Copy PN" /> : null}
                </div>
                <div className="bg-slate-50 p-3">
                  {previewUrl ? (
                    <img
                      src={previewUrl}
                      alt={`Sheet 1 preview of ${selectedDrawing.original_filename}`}
                      className="mx-auto max-h-[200px] w-full rounded-lg border border-slate-200 bg-white object-contain"
                    />
                  ) : (
                    <div className="flex h-36 items-center justify-center rounded-lg border border-slate-200 bg-white text-xs text-slate-400">
                      Sheet preview unavailable
                    </div>
                  )}
                </div>
                <div className="border-t border-slate-200 px-4 py-3">
                  <MetaGrid
                    items={[
                      { label: "Sheets", value: String(selectedDrawing.page_count || 1) },
                      { label: "Balloons", value: String(selectedDrawing.feature_count) },
                      { label: "Open flags", value: String(selectedDrawing.pending_review_count), accent: selectedDrawing.pending_review_count > 0 },
                      { label: "Units", value: selectedDrawing.units ?? "Mixed / auto" },
                    ]}
                  />
                </div>
              </Panel>

              {/* AI Inspection Gauge & Release Advisory Callout */}
              {selectedDrawing.pending_review_count > 0 ? (
                <Callout tone="warn" title="AI Metrology & Rule Advisory">
                  <p>
                    <span className="font-mono-num font-semibold">{selectedDrawing.pending_review_count}</span> characteristic
                    {selectedDrawing.pending_review_count === 1 ? " requires" : "s require"} engineer sign-off before AS9102 FAIR export.
                  </p>
                  {topSelectedFlag ? (
                    <p className="mt-1.5 font-mono-num text-[11px] text-amber-800">
                      Top flag: {topSelectedFlag.rule_id} — {topSelectedFlag.message}
                    </p>
                  ) : null}
                </Callout>
              ) : (
                <Callout tone="good" title="AI Inspection Readiness">
                  All {selectedDrawing.feature_count} ballooned characteristics cleared 18 shop rules and 10:1 gage checks. Ready for
                  Control Plan release and FAIR export.
                </Callout>
              )}

              {/* Staged Action Card */}
              <Panel className="space-y-3 p-4">
                <div className="flex items-center justify-between gap-2">
                  <Provenance>AS9102 / AIAG PPAP</Provenance>
                  <Badge tone={selectedDrawing.pending_review_count > 0 ? "action" : "good"}>
                    {selectedDrawing.pending_review_count > 0 ? "Needs review" : "Cleared"}
                  </Badge>
                </div>
                <p className="text-xs leading-relaxed text-slate-600">
                  {selectedDrawing.title ?? selectedDrawing.original_filename}
                </p>
                <div className="flex flex-col gap-2 pt-1">
                  {selectedDrawing.pending_review_count > 0 ? (
                    <Link to="/review" className="w-full">
                      <Button className="w-full">Review {selectedDrawing.pending_review_count} open flags</Button>
                    </Link>
                  ) : (
                    <Link to={`/plans/${selectedDrawing.id}`} className="w-full">
                      <Button className="w-full">Open control plan & FAIR</Button>
                    </Link>
                  )}
                  <div className="grid grid-cols-2 gap-2">
                    <Link to={`/drawings/${selectedDrawing.id}`}>
                      <Button variant="secondary" className="w-full">
                        Inspect print
                      </Button>
                    </Link>
                    <Button
                      variant="secondary"
                      disabled={reprocessing}
                      onClick={() => void reprocessSelected()}
                      className="w-full"
                    >
                      <RefreshCw size={13} className={reprocessing ? "animate-spin" : ""} aria-hidden="true" />
                      <span>{reprocessing ? "Running…" : "Re-process"}</span>
                    </Button>
                  </div>
                </div>
              </Panel>
            </div>
          ) : (
            <Panel className="p-4">
              <MicroLabel>Drawing context</MicroLabel>
              <p className="mt-2 text-xs text-slate-500">Select a drawing row to preview sheet geometry and metrology flags.</p>
            </Panel>
          )}
        </aside>
      </div>
    </div>
  );
}
