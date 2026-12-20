import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import { PlainEnglishBar } from "../components/PlainEnglishBar";
import { DrawingStatusBadge } from "../components/StatusBadge";
import { Alert, Button, EmptyState, KpiStrip, PageHeader, Panel, SectionHead, Skeleton, TextInput } from "../components/ui";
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

function matchesDrawing(drawing: Drawing, parsed: ParsedView | null, search: string): boolean {
  const haystack = `${drawing.part_number ?? ""} ${drawing.original_filename} ${drawing.title ?? ""}`.toLowerCase();
  if (search && !haystack.includes(search.toLowerCase())) return false;
  if (!parsed) return true;
  if (parsed.nist && !haystack.includes("nist")) return false;
  if (parsed.drawing && !haystack.includes(parsed.drawing.toLowerCase())) return false;
  if (parsed.search && !haystack.includes(parsed.search)) return false;
  if (parsed.sheet && drawing.page_count < parsed.sheet) return false;
  if (parsed.ctq && drawing.feature_count === 0) return false;
  if (parsed.lowConfidence && drawing.pending_review_count === 0) return false;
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

  function load() {
    setLoading(true);
    Promise.all([api.drawings(), api.reviewQueue(), api.health(), api.gages()])
      .then(([d, q, h, g]) => {
        setDrawings(d);
        setQueue(q);
        setHealth(h);
        setGages(g);
        setSelectedId((current) => current ?? d[0]?.id ?? null);
        setError(null);
      })
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    load();
  }, []);

  const visible = useMemo(() => {
    const rows = drawings.filter((drawing) => matchesDrawing(drawing, parsed, search));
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
  }, [drawings, parsed, search]);

  const released = drawings.filter((drawing) => drawing.status === "approved" && drawing.plan_item_count > 0).length;
  const overdue = gages.filter((gage) => gage.status === "cal_overdue").length;
  const inReview = drawings.filter((drawing) => drawing.pending_review_count > 0).length;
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

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-72 w-full" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-4">
        <Alert tone="error">{error}</Alert>
        <Button variant="secondary" onClick={load}>
          Try again
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Shop desk"
        description={`${queue.length} flags waiting · ${inReview} drawings in review · ${released} plans released`}
        search={
          <TextInput
            className="w-56"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search drawings"
            aria-label="Search drawings"
          />
        }
        primary={
          <Link to="/upload">
            <Button>Upload drawing</Button>
          </Link>
        }
      />

      <KpiStrip
        items={[
          { label: "Drawings in review", value: String(inReview), note: `${drawings.length} drawings on the desk` },
          { label: "Flags waiting", value: String(queue.length), note: "Nothing released until sign-off" },
          { label: "Plans released", value: String(released), note: `${health?.vision_mode ?? "unknown"} vision` },
          { label: "Gages cal-overdue", value: String(overdue), note: `${gages.length} gages in the crib` },
        ]}
      />

      <PlainEnglishBar onApply={setParsed} />

      {flagCounts.length > 0 ? (
        <Panel className="p-5">
          <p className="micro">Flags by rule</p>
          <div className="mt-4 space-y-3">
            {flagCounts.map(([ruleId, count]) => (
              <div key={ruleId} className="grid grid-cols-[160px_minmax(0,1fr)_40px] items-center gap-3">
                <p className="truncate font-mono text-xs text-secondary">{ruleId}</p>
                <div className="h-2 overflow-hidden rounded-pill bg-raised">
                  <div className="h-full rounded-pill bg-accent" style={{ width: `${(count / maxFlag) * 100}%` }} />
                </div>
                <p className="text-right font-mono text-xs tabular">{count}</p>
              </div>
            ))}
          </div>
        </Panel>
      ) : null}

      {drawings.length === 0 ? (
        <EmptyState
          title="No drawings yet"
          body="Download a sample print from the upload page, then process it to build the first control plan"
          action={
            <Link to="/upload">
              <Button>Upload a drawing</Button>
            </Link>
          }
        />
      ) : (
        <Panel className="overflow-hidden">
          <SectionHead title="Drawings · shop desk queue" hint="Tick a row to inspect" />
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line bg-raised">
                <tr>
                  <th className="micro px-5 py-3">Part</th>
                  <th className="micro hidden px-3 py-3 sm:table-cell">File</th>
                  <th className="micro hidden px-3 py-3 md:table-cell">Status</th>
                  <th className="micro px-3 py-3 text-right">Flags</th>
                  <th className="px-5 py-3"></th>
                </tr>
              </thead>
              <tbody>
                {visible.map((drawing) => {
                  const selected = selectedId === drawing.id;
                  return (
                    <tr
                      key={drawing.id}
                      onClick={() => setSelectedId(drawing.id)}
                      className={`cursor-pointer border-b border-line last:border-0 ${
                        selected ? "border-l-4 border-l-accent bg-accent-soft/60" : "hover:bg-raised"
                      }`}
                    >
                      <td className="px-5 py-3 font-medium">
                        {drawing.part_number ?? "—"} {drawing.drawing_rev ? `Rev ${drawing.drawing_rev}` : ""}
                      </td>
                      <td className="hidden px-3 py-3 font-mono text-xs text-secondary sm:table-cell">{drawing.original_filename}</td>
                      <td className="hidden px-3 py-3 md:table-cell">
                        <DrawingStatusBadge status={drawing.status} label={safeStatus(drawing.status)} />
                      </td>
                      <td className={`px-3 py-3 text-right font-mono tabular ${drawing.pending_review_count > 0 ? "font-semibold text-bad" : ""}`}>
                        {drawing.pending_review_count}
                      </td>
                      <td className="px-5 py-3 text-right">
                        <Link className="text-accent hover:underline" to={`/drawings/${drawing.id}`} onClick={(event) => event.stopPropagation()}>
                          Open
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
  );
}
