import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import { PlainEnglishBar } from "../components/PlainEnglishBar";
import { Badge, RuleBadge } from "../components/StatusBadge";
import {
  Alert,
  Balloon,
  Button,
  Callout,
  ConfidenceField,
  EmptyState,
  Field,
  KpiStrip,
  MetaGrid,
  MicroLabel,
  PageHeader,
  Panel,
  Provenance,
  SectionHead,
  Select,
  Skeleton,
  TextArea,
  TextInput,
} from "../components/ui";
import type { ParsedView } from "../plainEnglish";
import type { Gage, ReviewQueueItem } from "../types";
import { displaySheet } from "../types";

type StagedAction = "approve" | "reject";

interface StagedDecision {
  action: StagedAction;
  comment?: string;
  overrideGageId?: number;
}

function ReviewDrawer({
  selected,
  preview,
  gages,
  comments,
  overrides,
  staged,
  onComment,
  onOverride,
  onStage,
  onAccept,
}: {
  selected: ReviewQueueItem;
  preview: string | null;
  gages: Gage[];
  comments: Record<number, string>;
  overrides: Record<number, string>;
  staged: StagedDecision | undefined;
  onComment: (value: string) => void;
  onOverride: (value: string) => void;
  onStage: (action: StagedAction) => void;
  onAccept: () => void;
}) {
  const flags = selected.findings.filter((finding) => finding.result !== "pass");
  const recommendation = flags[0]?.message ?? selected.match_rationale ?? "Gage match looks capable. Confirm to write back.";
  return (
    <div className="space-y-4">
      <Panel className="overflow-hidden">
        <div className="px-4 py-3">
          <MicroLabel>Evidence</MicroLabel>
          <p className="mt-2 text-sm font-medium">
            {selected.part_number} · {selected.characteristic}
          </p>
        </div>
        {preview ? (
          <img src={preview} alt={`Sheet ${selected.sheet ?? 1}`} className="max-h-[220px] w-full bg-canvas object-contain" />
        ) : (
          <div className="flex h-32 items-center justify-center bg-canvas text-sm text-muted">Preview unavailable</div>
        )}
        <div className="px-4 py-3">
          <Provenance>FROM THE DRAWING</Provenance>
        </div>
      </Panel>

      <Panel className="p-4">
        <MicroLabel>Characteristic</MicroLabel>
        <p className="mt-2 font-mono text-sm tabular text-ink">
          {selected.nominal ?? "—"} {selected.unit} · {selected.tolerance_display}
        </p>
        <div className="mt-3">
          <ConfidenceField
            confidence={selected.confidence}
            accepted={selected.confidence >= 0.99}
            onAccept={onAccept}
            onEdit={() => {
              const next = window.prompt("Edit characteristic", selected.characteristic);
              if (next) onAccept();
            }}
          />
        </div>
        <div className="mt-4">
          <MetaGrid
            items={[
              { label: "Sheet", value: displaySheet(selected.sheet) },
              { label: "CTQ", value: selected.is_ctq ? "Yes" : "No", accent: selected.is_ctq },
              { label: "MMC", value: selected.material_condition ?? "—" },
              { label: "Gage", value: selected.selected_gage?.gage_id ?? selected.method_gage },
              { label: "Confidence", value: `${Math.round(selected.confidence * 100)}%` },
              { label: "Units", value: selected.unit },
            ]}
          />
        </div>
      </Panel>

      <Panel className="p-4">
        <MicroLabel>Gage match</MicroLabel>
        <p className="mt-2 text-sm text-ink">{selected.method_gage}</p>
        <p className="mt-1 text-sm text-secondary">{selected.match_rationale}</p>
        <Provenance>FROM GAGE CRIB</Provenance>
      </Panel>

      <Panel className="p-4">
        <MicroLabel>Rule findings</MicroLabel>
        <ul className="mt-3 space-y-2 text-sm">
          {flags.map((finding) => (
            <li key={finding.id} className="flex flex-wrap gap-2">
              <RuleBadge result={finding.result} />
              <span>
                <span className="font-mono text-xs text-muted">{finding.rule_id}</span> {finding.message}
              </span>
            </li>
          ))}
        </ul>
        <Provenance>FROM RULE ENGINE</Provenance>
      </Panel>

      <Callout tone={flags.some((finding) => finding.result === "fail") ? "warn" : "good"}>
        Recommended: {recommendation}
      </Callout>

      <Panel className="space-y-3 p-4">
        <Field label="Comment">
          <TextArea rows={3} value={comments[selected.id] ?? ""} onChange={(event) => onComment(event.target.value)} />
        </Field>
        <Field label="Override gage">
          <Select value={overrides[selected.id] ?? ""} onChange={(event) => onOverride(event.target.value)}>
            <option value="">Keep {selected.method_gage}</option>
            {gages.map((gage) => (
              <option key={gage.id} value={gage.id}>
                {gage.gage_id} · {gage.name}
              </option>
            ))}
          </Select>
        </Field>
        {staged ? (
          <p className="text-xs text-accent-ink">Staged {staged.action}. Confirm updates to write back.</p>
        ) : (
          <p className="text-xs text-muted">Approve to write back. Nothing is released until sign-off.</p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => onStage("approve")}>Approve</Button>
          <Button variant="danger" onClick={() => onStage("reject")}>
            Reject
          </Button>
        </div>
      </Panel>
    </div>
  );
}

export default function ReviewQueuePage() {
  const [items, setItems] = useState<ReviewQueueItem[]>([]);
  const [gages, setGages] = useState<Gage[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [comments, setComments] = useState<Record<number, string>>({});
  const [overrides, setOverrides] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState(false);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [checked, setChecked] = useState<Record<number, boolean>>({});
  const [staged, setStaged] = useState<Record<number, StagedDecision>>({});
  const [preview, setPreview] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [parsed, setParsed] = useState<ParsedView | null>(null);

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

  const visible = useMemo(() => {
    return items.filter((item) => {
      const haystack = `${item.characteristic} ${item.part_number ?? ""} ${item.drawing_filename}`.toLowerCase();
      if (search && !haystack.includes(search.toLowerCase())) return false;
      if (!parsed) return true;
      if (parsed.ctq && !item.is_ctq) return false;
      if (parsed.nist && !haystack.includes("nist")) return false;
      if (parsed.drawing && !haystack.includes(parsed.drawing.toLowerCase())) return false;
      if (parsed.search && !haystack.includes(parsed.search)) return false;
      if (parsed.sheet && (item.sheet ?? 1) !== parsed.sheet) return false;
      if (parsed.lowConfidence && item.confidence >= 0.75) return false;
      if (parsed.rule && !item.findings.some((finding) => finding.rule_id === parsed.rule)) return false;
      switch (parsed.status) {
        case "all":
        case "pending":
          return true;
        case "approved":
        case "rejected":
          return false;
        default: {
          const _exhaustive: never = parsed.status;
          return _exhaustive;
        }
      }
    });
  }, [items, parsed, search]);

  const selected = useMemo(
    () => visible.find((item) => item.id === selectedId) ?? visible[0] ?? null,
    [visible, selectedId],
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

  function stage(item: ReviewQueueItem, action: StagedAction) {
    const override = overrides[item.id] ? Number(overrides[item.id]) : undefined;
    setStaged((current) => ({
      ...current,
      [item.id]: { action, comment: comments[item.id] || undefined, overrideGageId: override },
    }));
    setChecked((current) => ({ ...current, [item.id]: true }));
  }

  async function confirmUpdates() {
    const ids = Object.keys(staged).map(Number);
    if (ids.length === 0) return;
    setBusy(true);
    try {
      for (const id of ids) {
        const decision = staged[id];
        const payload = { comment: decision.comment, override_gage_id: decision.overrideGageId };
        switch (decision.action) {
          case "approve":
            await api.approve(id, payload);
            break;
          case "reject":
            await api.reject(id, payload);
            break;
          default: {
            const _exhaustive: never = decision.action;
            return _exhaustive;
          }
        }
      }
      setStaged({});
      setChecked({});
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Review action failed");
    } finally {
      setBusy(false);
    }
  }

  async function acceptSelected() {
    if (!selected) return;
    try {
      await api.patchFeature(selected.drawing_id, selected.feature_id, { accept: true });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not accept extraction");
    }
  }

  const drawer = selected ? (
    <ReviewDrawer
      selected={selected}
      preview={preview}
      gages={gages}
      comments={comments}
      overrides={overrides}
      staged={staged[selected.id]}
      onComment={(value) => setComments({ ...comments, [selected.id]: value })}
      onOverride={(value) => setOverrides({ ...overrides, [selected.id]: value })}
      onStage={(action) => stage(selected, action)}
      onAccept={() => void acceptSelected()}
    />
  ) : null;

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-[480px] w-full" />
      </div>
    );
  }

  const stagedCount = Object.keys(staged).length;
  const ctqCount = items.filter((item) => item.is_ctq).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Review queue"
        description={`${items.length} flags waiting · ${stagedCount} staged · nothing released until sign-off`}
        search={
          <TextInput
            className="w-56"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search flags"
            aria-label="Search flags"
          />
        }
        primary={
          <Button disabled={busy || stagedCount === 0} onClick={() => void confirmUpdates()}>
            Confirm updates
          </Button>
        }
      />
      {error ? <Alert tone="error">{error}</Alert> : null}

      <KpiStrip
        items={[
          { label: "Waiting", value: String(items.length), note: "Flagged characteristics" },
          { label: "CTQ flags", value: String(ctqCount), note: "Need capable gages" },
          { label: "Staged", value: String(stagedCount), note: "Approve to write back" },
          { label: "Drawings", value: String(new Set(items.map((item) => item.drawing_id)).size), note: "Prints in this queue" },
        ]}
      />

      <PlainEnglishBar onApply={setParsed} />

      {items.length === 0 ? (
        <EmptyState
          title="Queue is clear"
          body="Every flagged characteristic is resolved. Confirm release on the control plan page before export"
          action={
            <Link to="/plans">
              <Button>Open control plans</Button>
            </Link>
          }
        />
      ) : (
        <>
          <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
          <Panel className="overflow-hidden">
            <SectionHead title="Review queue · flagged characteristics" hint="Approve to write back" />
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm md:min-w-[860px]">
                <thead className="border-b border-line bg-raised">
                  <tr>
                    <th className="px-4 py-3"></th>
                    <th className="micro px-3 py-3">Item</th>
                    <th className="micro px-3 py-3">Characteristic</th>
                    <th className="micro hidden px-3 py-3 md:table-cell">Part</th>
                    <th className="micro hidden px-3 py-3 lg:table-cell">Gage</th>
                    <th className="micro hidden px-3 py-3 sm:table-cell">Confidence</th>
                    <th className="micro px-4 py-3">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((item) => {
                    const active = selected?.id === item.id;
                    const stagedRow = staged[item.id];
                    const exception = item.findings.find((finding) => finding.result !== "pass");
                    return (
                      <tr
                        key={item.id}
                        onClick={() => setSelectedId(item.id)}
                        className={`cursor-pointer border-b border-line last:border-0 ${
                          active ? "border-l-4 border-l-accent bg-accent-soft/60" : "hover:bg-raised"
                        }`}
                      >
                        <td className="px-4 py-3">
                          <input
                            type="checkbox"
                            checked={Boolean(checked[item.id])}
                            onChange={(event) => {
                              event.stopPropagation();
                              setChecked({ ...checked, [item.id]: event.target.checked });
                              if (event.target.checked && !staged[item.id]) stage(item, "approve");
                            }}
                            aria-label={`Select ${item.characteristic}`}
                          />
                        </td>
                        <td className="px-3 py-3">
                          <Balloon n={item.item_number} />
                        </td>
                        <td className="px-3 py-3">
                          <p className="font-medium">{item.characteristic}</p>
                          <p className="mt-0.5 font-mono text-xs text-secondary md:hidden">{item.part_number}</p>
                          {exception ? <p className="mt-1 text-xs font-semibold text-bad">{exception.message}</p> : null}
                          {item.is_ctq ? (
                            <span className="mt-1 inline-block">
                              <Badge tone="ctq">CTQ</Badge>
                            </span>
                          ) : null}
                        </td>
                        <td className="hidden px-3 py-3 font-mono text-xs text-secondary md:table-cell">
                          {item.part_number} · {item.drawing_filename}
                        </td>
                        <td className="hidden px-3 py-3 lg:table-cell">{item.method_gage}</td>
                        <td className={`hidden px-3 py-3 font-mono tabular sm:table-cell ${item.confidence < 0.75 ? "font-semibold text-warn" : ""}`}>
                          {Math.round(item.confidence * 100)}%
                        </td>
                        <td className="px-4 py-3">
                          {stagedRow ? (
                            <Badge tone={stagedRow.action === "approve" ? "good" : "bad"}>
                              {stagedRow.action === "approve" ? "Staged approve" : "Staged reject"}
                            </Badge>
                          ) : (
                            <Button
                              className="h-8 px-3 text-xs"
                              onClick={(event) => {
                                event.stopPropagation();
                                stage(item, "approve");
                              }}
                            >
                              Approve
                            </Button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Panel>
          {drawer ? <aside className="xl:sticky xl:top-6">{drawer}</aside> : null}
          </div>
        </>
      )}
    </div>
  );
}
