import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import { Badge } from "../components/StatusBadge";
import { Alert, Button, EmptyState, PageHeader, Panel, Skeleton } from "../components/ui";
import type { Drawing, Health, ReviewQueueItem } from "../types";
import { drawingStatusLabel } from "../types";

function safeStatus(status: string): string {
  try {
    return drawingStatusLabel(status);
  } catch {
    return status;
  }
}

export default function DashboardPage() {
  const [drawings, setDrawings] = useState<Drawing[]>([]);
  const [queue, setQueue] = useState<ReviewQueueItem[]>([]);
  const [health, setHealth] = useState<Health | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  function load() {
    setLoading(true);
    Promise.all([api.drawings(), api.reviewQueue(), api.health()])
      .then(([d, q, h]) => {
        setDrawings(d);
        setQueue(q);
        setHealth(h);
        setError(null);
      })
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    load();
  }, []);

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
    <div className="space-y-8">
      <PageHeader
        title="Shop desk"
        description="Upload a print, clear flagged characteristics, then release the inspection control plan"
        actions={
          <Link to="/upload">
            <Button>Upload drawing</Button>
          </Link>
        }
      />

      <Panel className="flex flex-wrap items-center justify-between gap-4 px-5 py-5">
        <div>
          <p className="text-sm text-secondary">Waiting for review</p>
          <p className="mt-1 font-mono text-[32px] font-medium tabular leading-none text-ink">{queue.length}</p>
          <p className="mt-2 text-sm text-muted">
            {drawings.length} drawings · {health?.gage_count ?? 0} gages · {health?.vision_mode ?? "unknown"} vision
          </p>
        </div>
        {queue.length > 0 ? (
          <Link to="/review">
            <Button>Open review queue</Button>
          </Link>
        ) : (
          <Link to="/plans">
            <Button variant="secondary">Open control plans</Button>
          </Link>
        )}
      </Panel>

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
          <div className="flex items-center justify-between border-b border-line px-5 py-4">
            <h2 className="text-base font-medium">Recent drawings</h2>
            <Link to="/upload" className="text-sm text-accent hover:underline">
              Upload drawing
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line bg-canvas text-xs text-muted">
                <tr>
                  <th className="px-5 py-3 font-medium">Part</th>
                  <th className="hidden px-3 py-3 font-medium sm:table-cell">File</th>
                  <th className="hidden px-3 py-3 font-medium md:table-cell">Status</th>
                  <th className="px-3 py-3 text-right font-medium">Flags</th>
                  <th className="px-5 py-3"></th>
                </tr>
              </thead>
              <tbody>
                {drawings.map((drawing) => (
                  <tr key={drawing.id} className="border-b border-line last:border-0 hover:bg-canvas">
                    <td className="px-5 py-3 font-medium">
                      {drawing.part_number ?? "—"} {drawing.drawing_rev ? `Rev ${drawing.drawing_rev}` : ""}
                    </td>
                    <td className="hidden px-3 py-3 font-mono text-xs text-secondary sm:table-cell">{drawing.original_filename}</td>
                    <td className="hidden px-3 py-3 md:table-cell">
                      <Badge>{safeStatus(drawing.status)}</Badge>
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular">{drawing.pending_review_count}</td>
                    <td className="px-5 py-3 text-right">
                      <Link className="text-accent hover:underline" to={`/drawings/${drawing.id}`}>
                        Open
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}
    </div>
  );
}
