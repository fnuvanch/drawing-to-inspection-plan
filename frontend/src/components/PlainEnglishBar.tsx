import { FormEvent, useState } from "react";
import { Sparkles, X } from "lucide-react";
import { api } from "../api";
import {
  emptyView,
  hasActiveFilters,
  parsePlainEnglish,
  parsedViewFromApi,
  viewSourceLabel,
  type ParsedView,
} from "../plainEnglish";
import { Button, MicroLabel, TextInput } from "./ui";

const DEFAULT_SUGGESTIONS = [
  "CTQ flags",
  "GD&T callouts",
  "Low confidence",
  "Sheet 2",
  "Approved plans",
];

function buildActiveChips(view: ParsedView): Array<{ id: string; label: string; clear: (v: ParsedView) => ParsedView }> {
  const chips: Array<{ id: string; label: string; clear: (v: ParsedView) => ParsedView }> = [];
  if (view.ctq) chips.push({ id: "ctq", label: "CTQ / Critical", clear: (v) => ({ ...v, ctq: false }) });
  if (view.gdt) chips.push({ id: "gdt", label: "GD&T callouts", clear: (v) => ({ ...v, gdt: false }) });
  if (view.lowConfidence) {
    chips.push({ id: "lowConf", label: "Low confidence (<75%)", clear: (v) => ({ ...v, lowConfidence: false }) });
  }
  if (view.calOverdue) {
    chips.push({ id: "calOverdue", label: "Cal overdue", clear: (v) => ({ ...v, calOverdue: false }) });
  }
  if (view.nist) chips.push({ id: "nist", label: "NIST prints", clear: (v) => ({ ...v, nist: false, drawing: v.drawing === "nist" ? null : v.drawing }) });
  if (view.sheet !== null) chips.push({ id: "sheet", label: `Sheet ${view.sheet}`, clear: (v) => ({ ...v, sheet: null }) });
  if (view.status !== "all") chips.push({ id: "status", label: `Status: ${view.status}`, clear: (v) => ({ ...v, status: "all" }) });
  if (view.rule) chips.push({ id: "rule", label: `Rule: ${view.rule}`, clear: (v) => ({ ...v, rule: null }) });
  if (view.drawing && !(view.nist && view.drawing === "nist")) {
    chips.push({ id: "drawing", label: `Drawing: ${view.drawing}`, clear: (v) => ({ ...v, drawing: null }) });
  }
  if (view.search) chips.push({ id: "search", label: `Match: “${view.search}”`, clear: (v) => ({ ...v, search: null }) });
  if (view.groupBy !== "none") chips.push({ id: "group", label: `Grouped by ${view.groupBy}`, clear: (v) => ({ ...v, groupBy: "none" }) });
  if (view.sortFlagsDesc) chips.push({ id: "sort", label: "Sorted by flags", clear: (v) => ({ ...v, sortFlagsDesc: false }) });
  return chips;
}

export function PlainEnglishBar({
  value: activeView,
  onApply,
  suggestions = DEFAULT_SUGGESTIONS,
  placeholder = 'Try "CTQ flags on NIST", "GD&T low confidence", "sheet 2", or "approved plans"',
}: {
  value?: ParsedView | null;
  onApply: (parsed: ParsedView | null) => void;
  suggestions?: string[];
  placeholder?: string;
}) {
  const [input, setInput] = useState("");
  const [internalView, setInternalView] = useState<ParsedView | null>(null);
  const [busy, setBusy] = useState(false);

  const currentView = activeView !== undefined ? activeView : internalView;
  const chips = currentView ? buildActiveChips(currentView) : [];

  async function runQuery(query: string) {
    const trimmed = query.trim();
    if (!trimmed) {
      setInternalView(null);
      onApply(null);
      return;
    }
    setBusy(true);
    try {
      const remote = await api.interpretView(trimmed);
      const parsed = parsedViewFromApi(remote, trimmed);
      const next = hasActiveFilters(parsed) ? parsed : null;
      setInternalView(next);
      onApply(next);
    } catch {
      const parsed = parsePlainEnglish(trimmed);
      const next = hasActiveFilters(parsed) ? parsed : null;
      setInternalView(next);
      onApply(next);
    } finally {
      setBusy(false);
    }
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    void runQuery(input);
  }

  function clearAll() {
    setInput("");
    setInternalView(null);
    onApply(null);
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-xl border border-slate-200 bg-white px-4 py-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Sparkles size={13} strokeWidth={2} className="text-[var(--brand,#D97706)]" aria-hidden="true" />
          <MicroLabel>Edit this view in plain English</MicroLabel>
        </div>
        {currentView ? (
          <span className="font-mono-num text-[11px] text-slate-500">
            {viewSourceLabel(currentView.source)} · {currentView.note}
          </span>
        ) : null}
      </div>

      <div className="mt-2.5 flex flex-col gap-2 sm:flex-row">
        <TextInput
          value={input}
          onChange={(event) => setInput(event.target.value)}
          placeholder={placeholder}
          aria-label="Edit this view in plain English"
        />
        <div className="flex shrink-0 items-center gap-2">
          <Button type="submit" variant="secondary" disabled={busy}>
            {busy ? "Applying…" : "Apply view"}
          </Button>
          {chips.length > 0 ? (
            <Button type="button" variant="ghost" onClick={clearAll}>
              Reset
            </Button>
          ) : null}
        </div>
      </div>

      {chips.length > 0 ? (
        <div className="t-drawer-in mt-2.5 flex flex-wrap items-center gap-1.5">
          {chips.map((chip) => (
            <button
              key={chip.id}
              type="button"
              onClick={() => {
                if (!currentView) return;
                const updated = chip.clear(currentView);
                const next = hasActiveFilters(updated) ? updated : null;
                setInternalView(next);
                onApply(next);
                if (!next) setInput("");
              }}
              className="t-press t-focus inline-flex cursor-pointer items-center gap-1 rounded-full border border-[var(--brand-border,#FDE68A)] bg-[var(--brand-soft,#FEF3C7)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--brand-text,#92400E)] hover:opacity-90"
            >
              <span>{chip.label}</span>
              <X size={11} strokeWidth={2.2} aria-hidden="true" />
            </button>
          ))}
        </div>
      ) : (
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-slate-400">Quick filters:</span>
          {suggestions.map((phrase) => (
            <button
              key={phrase}
              type="button"
              onClick={() => {
                setInput(phrase);
                const parsed = parsePlainEnglish(phrase);
                const next = hasActiveFilters(parsed) ? parsed : emptyView();
                setInternalView(hasActiveFilters(next) ? next : null);
                onApply(hasActiveFilters(next) ? next : null);
              }}
              className="t-press t-focus cursor-pointer rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium text-slate-600 hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900"
            >
              {phrase}
            </button>
          ))}
        </div>
      )}
    </form>
  );
}
