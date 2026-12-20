import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import { Badge, RuleBadge } from "../components/StatusBadge";
import type { Gage, ReviewQueueItem } from "../types";

export default function ReviewQueuePage() {
  const [items, setItems] = useState<ReviewQueueItem[]>([]);
  const [gages, setGages] = useState<Gage[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [comments, setComments] = useState<Record<number, string>>({});
  const [overrides, setOverrides] = useState<Record<number, string>>({});
  const [busyId, setBusyId] = useState<number | null>(null);

  async function load() {
    setLoading(true);
    try {
      const [queue, inventory] = await Promise.all([api.reviewQueue(), api.gages()]);
      setItems(queue);
      setGages(inventory);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load review queue");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function decide(item: ReviewQueueItem, action: "approve" | "reject") {
    setBusyId(item.id);
    try {
      const override = overrides[item.id] ? Number(overrides[item.id]) : undefined;
      const payload = { comment: comments[item.id] || undefined, override_gage_id: override };
      if (action === "approve") await api.approve(item.id, payload);
      else await api.reject(item.id, payload);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Review action failed");
    } finally {
      setBusyId(null);
    }
  }

  if (loading) return <p className="text-sm text-slate-600">Loading review queue…</p>;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-semibold">Quality engineer review queue</h2>
        <p className="mt-1 text-sm text-slate-600">
          Only flagged characteristics appear here. Auto-approved items skip human review.
        </p>
      </div>
      {error && <p className="rounded border border-rose-200 bg-rose-50 p-4 text-rose-800">{error}</p>}
      {items.length === 0 ? (
        <div className="rounded-lg border border-ink/10 bg-white p-6 shadow-sm">
          <p className="text-sm text-slate-600">Queue is clear. Export is available from the control plan page.</p>
          <Link to="/plans" className="mt-3 inline-block text-sm text-teal hover:underline">
            Open control plans
          </Link>
        </div>
      ) : (
        items.map((item) => (
          <article key={item.id} className="rounded-lg border border-ink/10 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs uppercase tracking-wide text-slate-500">
                  {item.part_number} Rev {item.drawing_rev} · {item.drawing_filename}
                </p>
                <h3 className="text-lg font-semibold">
                  #{item.item_number} {item.sheet ? `Sheet ${item.sheet} · ` : ""}
                  {item.characteristic}
                  {item.is_reference ? " (REF)" : ""}
                </h3>
                <p className="text-sm text-slate-600">
                  {item.nominal ?? "—"} {item.unit} · {item.tolerance_display} · {item.gdnt_display}
                  {item.material_condition ? ` · ${item.material_condition}` : ""}
                </p>
              </div>
              <div className="flex gap-2">
                {item.is_ctq && <Badge tone="ctq">CTQ</Badge>}
                <Badge tone="warn">{`conf ${item.confidence.toFixed(2)}`}</Badge>
              </div>
            </div>
            <p className="mt-3 text-sm">
              <strong>Gage:</strong> {item.method_gage}
            </p>
            <p className="text-sm text-slate-600">{item.match_rationale}</p>
            <ul className="mt-3 space-y-1 text-sm">
              {item.findings
                .filter((finding) => finding.result !== "pass")
                .map((finding) => (
                  <li key={finding.id} className="flex gap-2">
                    <RuleBadge result={finding.result} />
                    <span>
                      {finding.rule_id}: {finding.message}
                    </span>
                  </li>
                ))}
            </ul>
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              <label className="text-sm">
                Comment
                <textarea
                  className="mt-1 w-full rounded border border-slate-300 p-2"
                  rows={2}
                  value={comments[item.id] ?? ""}
                  onChange={(event) => setComments({ ...comments, [item.id]: event.target.value })}
                />
              </label>
              <label className="text-sm">
                Override gage
                <select
                  className="mt-1 w-full rounded border border-slate-300 p-2"
                  value={overrides[item.id] ?? ""}
                  onChange={(event) => setOverrides({ ...overrides, [item.id]: event.target.value })}
                >
                  <option value="">Keep {item.method_gage}</option>
                  {gages.map((gage) => (
                    <option key={gage.id} value={gage.id}>
                      {gage.gage_id} · {gage.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="mt-4 flex gap-2">
              <button
                disabled={busyId === item.id}
                onClick={() => void decide(item, "approve")}
                className="rounded bg-teal px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
              >
                Approve
              </button>
              <button
                disabled={busyId === item.id}
                onClick={() => void decide(item, "reject")}
                className="rounded border border-rose-300 px-3 py-2 text-sm font-semibold text-rose-800 disabled:opacity-50"
              >
                Reject
              </button>
              <Link to={`/drawings/${item.drawing_id}`} className="px-3 py-2 text-sm text-teal hover:underline">
                Drawing detail
              </Link>
            </div>
          </article>
        ))
      )}
    </div>
  );
}
