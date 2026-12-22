import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Check, RotateCcw } from "lucide-react";
import { api } from "../api";
import { REFRESH_EVENT } from "../components/Layout";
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
  editing,
  draftChar,
  onDraftChar,
  onStartEdit,
  onCancelEdit,
  onSaveEdit,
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
  editing: boolean;
  draftChar: string;
  onDraftChar: (value: string) => void;
  onStartEdit: () => void;
  onCancelEdit: () => void;
  onSaveEdit: () => void;
  onComment: (value: string) => void;
  onOverride: (value: string) => void;
  onStage: (action: StagedAction) => void;
  onAccept: () => void;
}) {
  const flags = selected.findings.filter((finding) => finding.result !== "pass");
  const hasFail = flags.some((finding) => finding.result === "fail");
  const recommendation =
    flags[0]?.message ?? selected.match_rationale ?? "Matched gage meets 10:1 capability. Stage approval to write back.";

  return (
    <div key={selected.id} className="t-panel-swap space-y-4">
      {/* Drawing Evidence Card — uncropped object-contain */}
      <Panel className="overflow-hidden">
        <div className="border-b border-slate-200 px-4 py-3">
          <Provenance>{`FROM BALLOONED DWG · SHEET ${displaySheet(selected.sheet)}`}</Provenance>
          <p className="mt-1 text-sm font-semibold text-slate-900">
            {selected.part_number ?? selected.drawing_filename} · Balloon #{selected.item_number}
          </p>
        </div>
        <div className="bg-slate-50 p-3">
          {preview ? (
            <img
              src={preview}
              alt={`Sheet ${displaySheet(selected.sheet)}`}
              className="mx-auto max-h-[200px] w-full rounded-lg border border-slate-200 bg-white object-contain"
            />
          ) : (
            <div className="flex h-32 items-center justify-center rounded-lg border border-slate-200 bg-white text-xs text-slate-400">
              Preview unavailable
            </div>
          )}
        </div>
      </Panel>

      {/* Confidence-Flagged Extraction Card */}
      <Panel className="space-y-3 p-4">
        <div className="flex items-center justify-between gap-2">
          <Provenance>AS9102 / AIAG PPAP</Provenance>
          {selected.is_ctq ? <Badge tone="ctq">CTQ</Badge> : null}
        </div>

        {editing ? (
          <div className="t-drawer-in space-y-2 border-t border-slate-100 pt-2">
            <Field label="Edit extracted characteristic">
              <TextInput value={draftChar} onChange={(event) => onDraftChar(event.target.value)} />
            </Field>
            <div className="flex items-center gap-2">
              <Button size="sm" onClick={onSaveEdit}>
                Save & verify
              </Button>
              <Button size="sm" variant="secondary" onClick={onCancelEdit}>
                Cancel
              </Button>
            </div>
          </div>
        ) : (
          <div>
            <p className="text-sm font-semibold text-slate-900">{selected.characteristic}</p>
            <p className="mt-1 font-mono-num text-xs text-slate-600">
              {selected.nominal ?? "—"} {selected.unit} · Tol {selected.tolerance_display}
              {selected.gdnt_display && selected.gdnt_display !== "—" ? ` · ${selected.gdnt_display}` : ""}
            </p>
          </div>
        )}

        <ConfidenceField
          confidence={selected.confidence}
          accepted={selected.confidence >= 0.99}
          onAccept={onAccept}
          onEdit={onStartEdit}
        />

        <MetaGrid
          items={[
            { label: "Sheet", value: displaySheet(selected.sheet) },
            { label: "CTQ", value: selected.is_ctq ? "Critical" : "Standard", accent: selected.is_ctq },
            { label: "MMC", value: selected.material_condition ?? "RFS / —" },
            { label: "Matched gage", value: selected.selected_gage?.gage_id ?? selected.method_gage },
            { label: "Confidence", value: `${Math.round(selected.confidence * 100)}%` },
            { label: "Units", value: selected.unit },
          ]}
        />
      </Panel>

      {/* AI Inspection Gauge Recommendation Callout */}
      <Callout
        tone={hasFail ? "warn" : "good"}
        title={hasFail ? "AI Inspection Gauge & Rule Advisory" : "AI Inspection Gauge Recommendation"}
      >
        <p className="font-semibold">{selected.method_gage}</p>
        <p className="mt-1">{recommendation}</p>
        {selected.match_rationale && selected.match_rationale !== recommendation ? (
          <p className="mt-1 opacity-90">{selected.match_rationale}</p>
        ) : null}
      </Callout>

      {/* Rule Findings */}
      {flags.length > 0 ? (
        <Panel className="p-4">
          <div className="flex items-center justify-between gap-2 pb-2">
            <MicroLabel>Flagged rules</MicroLabel>
            <Provenance>18-RULE ENGINE</Provenance>
          </div>
          <ul className="divide-y divide-slate-100 text-xs">
            {flags.map((finding) => (
              <li key={finding.id} className="flex items-start gap-2 py-2 first:pt-1 last:pb-0">
                <RuleBadge result={finding.result} />
                <div className="min-w-0 flex-1">
                  <p className="font-mono-num text-[11px] font-semibold text-slate-700">{finding.rule_id}</p>
                  <p className="mt-0.5 text-slate-600">{finding.message}</p>
                </div>
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}

      {/* Staged Write-Back (HITL) Card */}
      <Panel className="space-y-3 p-4">
        <div className="flex items-center justify-between gap-2">
          <MicroLabel>Engineer disposition</MicroLabel>
          {staged ? (
            <Badge tone={staged.action === "approve" ? "good" : "bad"} animatePop>
              {staged.action === "approve" ? "Staged · Approve" : "Staged · Reject"}
            </Badge>
          ) : (
            <Badge tone="action">Staged HITL</Badge>
          )}
        </div>

        <Field label="Override gage (optional)">
          <Select value={overrides[selected.id] ?? ""} onChange={(event) => onOverride(event.target.value)}>
            <option value="">Keep {selected.method_gage}</option>
            {gages.map((gage) => (
              <option key={gage.id} value={gage.id}>
                {gage.gage_id} · {gage.name}
              </option>
            ))}
          </Select>
        </Field>

        <Field label="Engineering note">
          <TextArea
            rows={2}
            placeholder="Document tolerance clarification or alternate gage basis…"
            value={comments[selected.id] ?? ""}
            onChange={(event) => onComment(event.target.value)}
          />
        </Field>

        <p className="text-[11px] text-slate-500">
          {staged
            ? `Staged to ${staged.action}. Click Confirm updates in the header to write back to the Control Plan.`
            : "Decisions stay staged until you confirm updates. Nothing releases without human sign-off."}
        </p>

        <div className="grid grid-cols-2 gap-2 pt-1">
          <Button onClick={() => onStage("approve")}>Stage Approve</Button>
          <Button variant="danger" onClick={() => onStage("reject")}>
            Stage Reject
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
  const [notice, setNotice] = useState<string | null>(null);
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
  const [editing, setEditing] = useState(false);
  const [draftChar, setDraftChar] = useState("");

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
      const haystack = `${item.characteristic} ${item.part_number ?? ""} ${item.drawing_filename} ${item.gdnt_display}`.toLowerCase();
      if (search && !haystack.includes(search.toLowerCase())) return false;
      if (!parsed) return true;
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
    setEditing(false);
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
    setNotice(null);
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
      setNotice(`Committed ${ids.length} staged review decision${ids.length === 1 ? "" : "s"} to Control Plan.`);
      window.dispatchEvent(new CustomEvent(REFRESH_EVENT));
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
      window.dispatchEvent(new CustomEvent(REFRESH_EVENT));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not accept extraction");
    }
  }

  async function saveEditSelected() {
    if (!selected || !draftChar.trim()) return;
    try {
      await api.patchFeature(selected.drawing_id, selected.feature_id, { characteristic: draftChar.trim(), accept: true });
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
        <Skeleton className="h-10 w-56" />
        <Skeleton className="h-[460px] w-full" />
      </div>
    );
  }

  const stagedCount = Object.keys(staged).length;
  const ctqCount = items.filter((item) => item.is_ctq).length;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Review queue"
        description={`${items.length} flagged characteristics · ${stagedCount} staged for write-back`}
        search={
          <TextInput
            className="w-52 sm:w-56"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search flags or part…"
            aria-label="Search flags"
          />
        }
        secondary={
          stagedCount > 0 ? (
            <Button
              variant="secondary"
              onClick={() => {
                setStaged({});
                setChecked({});
              }}
            >
              <RotateCcw size={13} aria-hidden="true" />
              <span>Reset staged</span>
            </Button>
          ) : undefined
        }
        primary={
          <Button disabled={busy || stagedCount === 0} onClick={() => void confirmUpdates()}>
            <Check size={14} strokeWidth={2.2} aria-hidden="true" />
            <span>{busy ? "Writing back…" : stagedCount > 0 ? `Confirm updates (${stagedCount})` : "Confirm updates"}</span>
          </Button>
        }
      />

      {error ? <Alert tone="error">{error}</Alert> : null}
      {notice ? <Alert tone="good">{notice}</Alert> : null}

      <KpiStrip
        items={[
          { label: "Waiting review", value: String(items.length), note: "Flagged ballooned callouts" },
          { label: "CTQ flags", value: String(ctqCount), note: "Require 10:1 capable gage" },
          {
            label: "Staged write-backs",
            value: String(stagedCount),
            note: "Commit with Confirm updates",
            popKey: stagedCount,
          },
          {
            label: "Affected prints",
            value: String(new Set(items.map((item) => item.drawing_id)).size),
            note: "Drawings gated from release",
          },
        ]}
      />

      <PlainEnglishBar
        value={parsed}
        onApply={setParsed}
        suggestions={["CTQ flags", "GD&T", "Low confidence", "10:1", "Missing tolerance"]}
      />

      {items.length === 0 ? (
        <EmptyState
          title="Review queue is clear"
          body="Every flagged characteristic is resolved. Open Control Plan to sign off release and export AS9102 FAIR."
          action={
            <Link to="/plans">
              <Button>Open control plan</Button>
            </Link>
          }
        />
      ) : (
        <div className="flex flex-col gap-6 xl:flex-row xl:items-start">
          {/* Zone B: Flagged Characteristics Master Table */}
          <div className="min-w-0 flex-1">
            <Panel className="overflow-hidden">
              <SectionHead
                title="Flagged characteristics"
                hint="STAGED FOR CONTROL PLAN WRITE-BACK"
                right={<span className="font-mono-num text-[11px] text-slate-500">{visible.length} shown</span>}
              />
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50/80">
                    <tr>
                      <th className="w-9 py-2.5 pl-3.5 pr-1"></th>
                      <th className="micro-label w-12 px-1.5 py-2.5">#</th>
                      <th className="micro-label px-2.5 py-2.5">Characteristic & flag</th>
                      <th className="micro-label hidden w-28 px-2 py-2.5 2xl:table-cell">Matched gage</th>
                      <th className="micro-label hidden w-16 px-2 py-2.5 text-right sm:table-cell">Conf.</th>
                      <th className="micro-label w-28 py-2.5 pl-2 pr-3.5 text-right">Stage</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {visible.map((item) => {
                      const active = selected?.id === item.id;
                      const stagedRow = staged[item.id];
                      const exception = item.findings.find((finding) => finding.result !== "pass");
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
                          <td className="py-3 pl-3.5 pr-1 align-top">
                            <input
                              type="checkbox"
                              checked={Boolean(checked[item.id])}
                              onChange={(event) => {
                                event.stopPropagation();
                                setChecked({ ...checked, [item.id]: event.target.checked });
                                if (event.target.checked && !staged[item.id]) stage(item, "approve");
                                if (!event.target.checked && staged[item.id]) {
                                  const next = { ...staged };
                                  delete next[item.id];
                                  setStaged(next);
                                }
                              }}
                              aria-label={`Select ${item.characteristic}`}
                              className="mt-0.5 h-4 w-4 cursor-pointer rounded border-slate-300 accent-[var(--brand,#D97706)]"
                            />
                          </td>
                          <td className="px-1.5 py-3 align-top">
                            <Balloon n={item.item_number} active={active} />
                          </td>
                          <td className="min-w-0 px-2.5 py-3 align-top">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="font-semibold text-slate-900">{item.characteristic}</p>
                              {item.is_ctq ? <Badge tone="ctq">CTQ</Badge> : null}
                            </div>
                            <p className="mt-0.5 truncate font-mono-num text-[11px] text-slate-500">
                              {item.part_number ?? item.drawing_filename}
                              <span className="2xl:hidden"> · {item.method_gage}</span>
                            </p>
                            {exception ? (
                              <p className="mt-1 text-xs font-medium leading-snug text-rose-700">{exception.message}</p>
                            ) : null}
                          </td>
                          <td className="hidden px-2 py-3 align-top text-xs text-slate-700 2xl:table-cell">
                            {item.method_gage}
                          </td>
                          <td
                            className={`hidden px-2 py-3 text-right align-top font-mono-num text-xs sm:table-cell ${
                              item.confidence < 0.75 ? "font-semibold text-amber-800" : "text-slate-600"
                            }`}
                          >
                            {Math.round(item.confidence * 100)}%
                          </td>
                          <td className="py-3 pl-2 pr-3.5 text-right align-top">
                            {stagedRow ? (
                              <Badge tone={stagedRow.action === "approve" ? "good" : "bad"} animatePop>
                                {stagedRow.action === "approve" ? "Staged" : "Rejected"}
                              </Badge>
                            ) : (
                              <Button
                                size="sm"
                                variant="secondary"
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
          </div>

          {/* Zone C: Context & Disposition Drawer (360px) */}
          {selected ? (
            <aside className="w-full shrink-0 xl:sticky xl:top-6 xl:w-[360px]">
              <ReviewDrawer
                selected={selected}
                preview={preview}
                gages={gages}
                comments={comments}
                overrides={overrides}
                staged={staged[selected.id]}
                editing={editing}
                draftChar={draftChar}
                onDraftChar={setDraftChar}
                onStartEdit={() => {
                  setDraftChar(selected.characteristic);
                  setEditing(true);
                }}
                onCancelEdit={() => setEditing(false)}
                onSaveEdit={() => void saveEditSelected()}
                onComment={(value) => setComments({ ...comments, [selected.id]: value })}
                onOverride={(value) => setOverrides({ ...overrides, [selected.id]: value })}
                onStage={(action) => stage(selected, action)}
                onAccept={() => void acceptSelected()}
              />
            </aside>
          ) : null}
        </div>
      )}
    </div>
  );
}
