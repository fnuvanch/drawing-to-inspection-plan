import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import { Badge, RuleBadge } from "../components/StatusBadge";
import { Alert, Balloon, Button, EmptyState, Field, PageHeader, Panel, Select, Skeleton, TextArea } from "../components/ui";
import type { Gage, ReviewQueueItem } from "../types";

export default function ReviewQueuePage() {
  const [items, setItems] = useState<ReviewQueueItem[]>([]);
  const [gages, setGages] = useState<Gage[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [comments, setComments] = useState<Record<number, string>>({});
  const [overrides, setOverrides] = useState<Record<number, string>>({});
  const [busyId, setBusyId] = useState<number | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [preview, setPreview] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    try {
      const [queue, inventory] = await Promise.all([api.reviewQueue(), api.gages()]);
      setItems(queue);
      setGages(inventory);
      setSelectedId((current) => {
        if (current && queue.some((item) => item.id === current)) return current;
        return queue[0]?.id ?? null;
      });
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

  const selected = useMemo(
    () => items.find((item) => item.id === selectedId) ?? items[0] ?? null,
    [items, selectedId],
  );

  useEffect(() => {
    if (!selected) {
      setPreview((current) => {
        if (current) URL.revokeObjectURL(current);
        return null;
      });
      return;
    }
    let cancelled = false;
    const sheet = selected.sheet && selected.sheet > 0 ? selected.sheet : 1;
    api
      .previewBlob(selected.drawing_id, sheet)
      .then((url) => {
        if (cancelled) {
          URL.revokeObjectURL(url);
          return;
        }
        setPreview((current) => {
          if (current) URL.revokeObjectURL(current);
          return url;
        });
      })
      .catch(() => {
        if (!cancelled) {
          setPreview((current) => {
            if (current) URL.revokeObjectURL(current);
            return null;
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [selected]);

  async function decide(item: ReviewQueueItem, action: "approve" | "reject") {
    setBusyId(item.id);
    try {
      const override = overrides[item.id] ? Number(overrides[item.id]) : undefined;
      const payload = { comment: comments[item.id] || undefined, override_gage_id: override };
      switch (action) {
        case "approve":
          await api.approve(item.id, payload);
          break;
        case "reject":
          await api.reject(item.id, payload);
          break;
        default: {
          const _exhaustive: never = action;
          return _exhaustive;
        }
      }
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Review action failed");
    } finally {
      setBusyId(null);
    }
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-[480px] w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Review queue"
        description="Only flagged characteristics appear here. Auto-approved items skip human review"
      />
      {error ? <Alert tone="error">{error}</Alert> : null}
      {items.length === 0 ? (
        <EmptyState
          title="Queue is clear"
          body="Every flagged characteristic is resolved. Export is available from the control plan page"
          action={
            <Link to="/plans">
              <Button>Open control plans</Button>
            </Link>
          }
        />
      ) : (
        <div className="grid gap-4 xl:grid-cols-[280px_minmax(0,1fr)]">
          <Panel className="order-2 overflow-hidden xl:order-1">
            <div className="border-b border-line px-4 py-3">
              <p className="text-sm font-medium">{items.length} waiting</p>
            </div>
            <ul className="max-h-[70vh] overflow-y-auto">
              {items.map((item) => {
                const active = selected?.id === item.id;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedId(item.id)}
                      className={`flex w-full items-start gap-3 border-b border-line px-4 py-3 text-left ${
                        active ? "bg-accent-soft" : "hover:bg-canvas"
                      }`}
                    >
                      <Balloon n={item.item_number} />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-ink">{item.characteristic}</span>
                        <span className="mt-0.5 block truncate font-mono text-xs text-muted">
                          {item.part_number} · {item.drawing_filename}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </Panel>

          {selected ? (
            <div className="order-1 space-y-4 xl:order-2">
              <Panel className="overflow-hidden">
                {preview ? (
                  <img
                    src={preview}
                    alt={`Sheet ${selected.sheet ?? 1} of ${selected.drawing_filename}`}
                    className="max-h-[280px] w-full bg-canvas object-contain"
                  />
                ) : (
                  <div className="flex h-40 items-center justify-center bg-canvas text-sm text-muted">Preview unavailable</div>
                )}
              </Panel>
              <Panel className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-mono text-xs text-muted">
                      {selected.part_number} Rev {selected.drawing_rev} · {selected.drawing_filename}
                    </p>
                    <h2 className="mt-2 flex items-center gap-2 text-xl font-medium">
                      <Balloon n={selected.item_number} />
                      {selected.sheet ? `Sheet ${selected.sheet} · ` : ""}
                      {selected.characteristic}
                      {selected.is_reference ? " (REF)" : ""}
                    </h2>
                    <p className="mt-2 font-mono text-sm tabular text-secondary">
                      {selected.nominal ?? "—"} {selected.unit} · {selected.tolerance_display} · {selected.gdnt_display}
                      {selected.material_condition ? ` · ${selected.material_condition}` : ""}
                    </p>
                  </div>
                  <div className="flex gap-3">
                    {selected.is_ctq ? <Badge tone="ctq">CTQ</Badge> : null}
                    <Badge tone="warn">{`conf ${selected.confidence.toFixed(2)}`}</Badge>
                  </div>
                </div>
                <p className="mt-4 text-sm">
                  <span className="font-medium">Gage:</span> {selected.method_gage}
                </p>
                <p className="mt-1 text-sm text-secondary">{selected.match_rationale}</p>
                <ul className="mt-4 space-y-2 text-sm">
                  {selected.findings
                    .filter((finding) => finding.result !== "pass")
                    .map((finding) => (
                      <li key={finding.id} className="flex flex-wrap gap-2">
                        <RuleBadge result={finding.result} />
                        <span>
                          <span className="font-mono text-xs text-muted">{finding.rule_id}</span> {finding.message}
                        </span>
                      </li>
                    ))}
                </ul>
                <div className="mt-5 grid gap-4 md:grid-cols-2">
                  <Field label="Comment">
                    <TextArea
                      rows={3}
                      value={comments[selected.id] ?? ""}
                      onChange={(event) => setComments({ ...comments, [selected.id]: event.target.value })}
                    />
                  </Field>
                  <Field label="Override gage">
                    <Select
                      value={overrides[selected.id] ?? ""}
                      onChange={(event) => setOverrides({ ...overrides, [selected.id]: event.target.value })}
                    >
                      <option value="">Keep {selected.method_gage}</option>
                      {gages.map((gage) => (
                        <option key={gage.id} value={gage.id}>
                          {gage.gage_id} · {gage.name}
                        </option>
                      ))}
                    </Select>
                  </Field>
                </div>
                <div className="mt-5 flex flex-wrap gap-2">
                  <Button disabled={busyId === selected.id} onClick={() => void decide(selected, "approve")}>
                    Approve
                  </Button>
                  <Button
                    variant="danger"
                    disabled={busyId === selected.id}
                    onClick={() => void decide(selected, "reject")}
                  >
                    Reject
                  </Button>
                  <Link to={`/drawings/${selected.drawing_id}`} className="inline-flex h-10 items-center px-3 text-sm text-accent hover:underline">
                    Drawing detail
                  </Link>
                </div>
              </Panel>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
