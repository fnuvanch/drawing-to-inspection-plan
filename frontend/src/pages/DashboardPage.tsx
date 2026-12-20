import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import { Badge } from "../components/StatusBadge";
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

  useEffect(() => {
    Promise.all([api.drawings(), api.reviewQueue(), api.health()])
      .then(([d, q, h]) => {
        setDrawings(d);
        setQueue(q);
        setHealth(h);
      })
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <p className="text-sm text-slate-600">Loading shop status…</p>;
  if (error) return <p className="rounded border border-rose-200 bg-rose-50 p-4 text-rose-800">{error}</p>;

  return (
    <div className="space-y-8">
      <section>
        <h2 className="text-2xl font-semibold">Quality engineering desk</h2>
        <p className="mt-1 max-w-3xl text-sm text-slate-600">
          Upload a drawing, extract characteristics, match shop gages, and release an inspection
          control plan after flagged items are reviewed.
        </p>
      </section>

      <section className="grid gap-4 md:grid-cols-4">
        <Stat label="Drawings" value={String(drawings.length)} />
        <Stat label="Review queue" value={String(queue.length)} />
        <Stat label="Gage inventory" value={String(health?.gage_count ?? 0)} />
        <Stat label="Vision mode" value={health?.vision_mode ?? "—"} />
      </section>

      <section className="rounded-lg border border-ink/10 bg-white p-5 shadow-sm">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="font-semibold">Recent drawings</h3>
          <Link to="/upload" className="text-sm font-medium text-teal hover:underline">
            Upload drawing
          </Link>
        </div>
        {drawings.length === 0 ? (
          <p className="text-sm text-slate-600">
            No drawings yet. Start with a sample file from the upload page.
          </p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="border-b text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="py-2">Part</th>
                <th>File</th>
                <th>Status</th>
                <th>Flags</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {drawings.map((drawing) => (
                <tr key={drawing.id} className="border-b border-slate-100">
                  <td className="py-2 font-medium">
                    {drawing.part_number ?? "—"} {drawing.drawing_rev ? `Rev ${drawing.drawing_rev}` : ""}
                  </td>
                  <td>{drawing.original_filename}</td>
                  <td>
                    <Badge>{safeStatus(drawing.status)}</Badge>
                  </td>
                  <td>{drawing.pending_review_count}</td>
                  <td className="text-right">
                    <Link className="text-teal hover:underline" to={`/drawings/${drawing.id}`}>
                      Open
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-ink/10 bg-white p-4 shadow-sm">
      <p className="text-xs uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-semibold">{value}</p>
    </div>
  );
}
