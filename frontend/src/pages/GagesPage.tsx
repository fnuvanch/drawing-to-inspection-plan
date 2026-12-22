import { FormEvent, useEffect, useMemo, useState } from "react";
import { RefreshCw, Upload } from "lucide-react";
import { api } from "../api";
import { useAuth } from "../auth";
import { REFRESH_EVENT } from "../components/Layout";
import { PlainEnglishBar } from "../components/PlainEnglishBar";
import { GageBadge } from "../components/StatusBadge";
import {
  Alert,
  Button,
  Callout,
  CopyButton,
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
  TextInput,
} from "../components/ui";
import type { ParsedView } from "../plainEnglish";
import type { Gage } from "../types";
import { gageTypeLabel } from "../types";

const TYPES = [
  "",
  "micrometer",
  "caliper",
  "pin_gage",
  "cmm",
  "height_gage",
  "bore_gage",
  "thread_plug",
  "thread_ring",
  "sine_bar",
  "protractor",
];
const STATUSES = ["", "available", "cal_overdue"];

function typeLabel(value: string): string {
  if (!value) return "All gage types";
  try {
    return gageTypeLabel(value);
  } catch {
    return value;
  }
}

function statusLabel(value: string): string {
  if (!value) return "All cal statuses";
  if (value === "available") return "Available";
  if (value === "cal_overdue") return "Cal overdue";
  return value;
}

export default function GagesPage() {
  const { user } = useAuth();
  const [gages, setGages] = useState<Gage[]>([]);
  const [gageType, setGageType] = useState("");
  const [status, setStatus] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [replace, setReplace] = useState(false);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState("");
  const [parsed, setParsed] = useState<ParsedView | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const isAdmin = user?.role === "admin";

  async function load() {
    setLoading(true);
    try {
      const rows = await api.gages({ gage_type: gageType || undefined, status: status || undefined });
      setGages(rows);
      setSelectedId((current) => (current && rows.some((row) => row.id === current) ? current : (rows[0]?.id ?? null)));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load inventory");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, [gageType, status]);

  const visible = useMemo(() => {
    return gages.filter((gage) => {
      const haystack = `${gage.gage_id} ${gage.name} ${gage.location} ${gage.gage_type}`.toLowerCase();
      if (search && !haystack.includes(search.toLowerCase())) return false;
      if (!parsed) return true;
      if (parsed.calOverdue && gage.status !== "cal_overdue") return false;
      if (parsed.search && !haystack.includes(parsed.search)) return false;
      return true;
    });
  }, [gages, parsed, search]);

  const selectedGage = useMemo(
    () => visible.find((gage) => gage.id === selectedId) ?? visible[0] ?? null,
    [visible, selectedId],
  );

  async function onImport(event: FormEvent) {
    event.preventDefault();
    if (!csvFile) return;
    setBusy(true);
    setNotice(null);
    try {
      const result = await api.importGages(csvFile, replace);
      setNotice(`Imported ${result.imported}, updated ${result.updated}. Crib now tracks ${result.gage_count} assets.`);
      window.dispatchEvent(new CustomEvent(REFRESH_EVENT));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "CSV import failed");
    } finally {
      setBusy(false);
    }
  }

  async function onReseed() {
    setBusy(true);
    setNotice(null);
    try {
      const result = await api.reseedGages();
      setNotice(`Crib reseeded to ${result.gage_count} calibrated catalog gages.`);
      window.dispatchEvent(new CustomEvent(REFRESH_EVENT));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Reseed failed");
    } finally {
      setBusy(false);
    }
  }

  const overdue = gages.filter((gage) => gage.status === "cal_overdue").length;
  const available = gages.filter((gage) => gage.status === "available").length;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Gage crib inventory"
        description="Automated matching enforces range coverage, 10:1 capability ratio, and calibration currency"
        search={
          <TextInput
            className="w-52 sm:w-56"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search asset ID or bench…"
            aria-label="Search gages"
          />
        }
        primary={
          isAdmin ? (
            <Button type="button" disabled={busy} onClick={() => void onReseed()}>
              <RefreshCw size={14} className={busy ? "animate-spin" : ""} aria-hidden="true" />
              <span>Reseed catalog</span>
            </Button>
          ) : undefined
        }
      />

      {notice ? <Alert tone="good">{notice}</Alert> : null}
      {error ? <Alert tone="error">{error}</Alert> : null}

      <div className="flex flex-col gap-6 xl:flex-row xl:items-start">
        {/* Zone B: KPIs + Plain-English Filter + Crib Register Table */}
        <div className="min-w-0 flex-1 space-y-5">
          <KpiStrip
            items={[
              { label: "Gages in crib", value: String(gages.length), note: "Active metrology register" },
              { label: "Available", value: String(available), note: "In calibration & ready" },
              { label: "Cal overdue", value: String(overdue), note: "Blocked for CTQ callouts" },
              { label: "Bench locations", value: String(new Set(gages.map((gage) => gage.location)).size), note: "Crib drawers & labs" },
            ]}
          />

          <PlainEnglishBar
            value={parsed}
            onApply={setParsed}
            suggestions={["Cal overdue", "cmm", "pin_gage", "micrometer", "thread"]}
            placeholder='Filter gages in plain English: "cal overdue", "cmm", "pin_gage"'
          />

          <div className="flex flex-wrap gap-2.5">
            <Select className="w-48" value={gageType} onChange={(event) => setGageType(event.target.value)} aria-label="Filter by gage type">
              {TYPES.map((value) => (
                <option key={value || "all"} value={value}>
                  {typeLabel(value)}
                </option>
              ))}
            </Select>
            <Select className="w-44" value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Filter by calibration status">
              {STATUSES.map((value) => (
                <option key={value || "all"} value={value}>
                  {statusLabel(value)}
                </option>
              ))}
            </Select>
          </div>

          {loading ? <Skeleton className="h-64 w-full" /> : null}

          {!loading && visible.length === 0 ? (
            <EmptyState
              title="No gages match current filters"
              body="Clear the type or calibration filter, or sign in as admin to import a gage crib CSV."
            />
          ) : null}

          {!loading && visible.length > 0 ? (
            <Panel className="overflow-hidden">
              <SectionHead
                title="Crib register"
                hint="FROM GAGE CRIB"
                right={<span className="font-mono-num text-[11px] text-slate-500">{visible.length} assets</span>}
              />
              <div className="overflow-x-auto">
                <table className="w-full min-w-[780px] text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50/80">
                    <tr>
                      <th className="micro-label px-4 py-2.5">Asset ID</th>
                      <th className="micro-label px-3 py-2.5">Name</th>
                      <th className="micro-label px-3 py-2.5">Type</th>
                      <th className="micro-label px-3 py-2.5">Range</th>
                      <th className="micro-label px-3 py-2.5">Res / Unc</th>
                      <th className="micro-label px-3 py-2.5">Cal due</th>
                      <th className="micro-label px-4 py-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {visible.map((gage) => {
                      const active = selectedGage?.id === gage.id;
                      return (
                        <tr
                          key={gage.id}
                          aria-selected={active}
                          onClick={() => setSelectedId(gage.id)}
                          className={`t-focus cursor-pointer transition-colors ${
                            active
                              ? "border-l-[3px] border-l-[var(--brand,#D97706)] bg-[var(--brand-soft,#FEF3C7)]/40"
                              : "border-l-[3px] border-l-transparent hover:bg-slate-50"
                          }`}
                        >
                          <td className="px-4 py-3 font-mono-num text-xs font-semibold text-slate-900">{gage.gage_id}</td>
                          <td className="px-3 py-3 text-slate-800">{gage.name}</td>
                          <td className="px-3 py-3 text-xs text-slate-600">{typeLabel(gage.gage_type)}</td>
                          <td className="px-3 py-3 font-mono-num text-xs text-slate-700">
                            {gage.range_min}–{gage.range_max} {gage.units}
                          </td>
                          <td className="px-3 py-3 font-mono-num text-xs text-slate-600">
                            {gage.resolution} / {gage.uncertainty}
                          </td>
                          <td
                            className={`px-3 py-3 font-mono-num text-xs ${
                              gage.status === "cal_overdue" ? "font-semibold text-rose-700" : "text-slate-600"
                            }`}
                          >
                            {gage.calibration_due ?? "—"}
                          </td>
                          <td className="px-4 py-3">
                            <GageBadge status={gage.status} />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Panel>
          ) : null}
        </div>

        {/* Zone C: Selected Gage Context + Admin CSV Import (360px) */}
        <aside className="w-full shrink-0 space-y-4 xl:sticky xl:top-6 xl:w-[360px]">
          {selectedGage ? (
            <div key={selectedGage.id} className="t-panel-swap space-y-4">
              <Panel className="space-y-3 p-4">
                <div className="flex items-center justify-between gap-2">
                  <Provenance>FROM GAGE CRIB</Provenance>
                  <CopyButton value={selectedGage.gage_id} label="Copy ID" />
                </div>
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-mono-num text-sm font-bold text-slate-900">{selectedGage.gage_id}</p>
                    <GageBadge status={selectedGage.status} />
                  </div>
                  <p className="mt-1 text-xs font-medium text-slate-700">{selectedGage.name}</p>
                </div>

                <MetaGrid
                  items={[
                    { label: "Category", value: typeLabel(selectedGage.gage_type) },
                    { label: "Range", value: `${selectedGage.range_min}–${selectedGage.range_max} ${selectedGage.units}` },
                    { label: "Resolution", value: `${selectedGage.resolution} ${selectedGage.units}` },
                    { label: "Uncertainty", value: `${selectedGage.uncertainty} ${selectedGage.units}` },
                    {
                      label: "Min 10:1 tol band",
                      value: `${(Math.max(selectedGage.resolution, selectedGage.uncertainty) * 10).toFixed(4)} ${selectedGage.units}`,
                      accent: true,
                    },
                    { label: "Location", value: selectedGage.location },
                  ]}
                />

                {selectedGage.notes ? (
                  <p className="border-t border-slate-100 pt-2.5 text-xs leading-relaxed text-slate-600">{selectedGage.notes}</p>
                ) : null}
              </Panel>

              {selectedGage.status === "cal_overdue" ? (
                <Callout tone="warn" title="Calibration lock active">
                  Calibration due {selectedGage.calibration_due ?? "past due"}. Matcher automatically penalizes this asset and blocks CTQ assignment.
                </Callout>
              ) : (
                <Callout tone="good" title="10:1 Capability Ready">
                  Calibrated through {selectedGage.calibration_due ?? "current cycle"}. Eligible for automated characteristic matching.
                </Callout>
              )}
            </div>
          ) : null}

          {isAdmin ? (
            <Panel className="space-y-3 p-4">
              <MicroLabel>Import crib CSV</MicroLabel>
              <p className="text-xs leading-relaxed text-slate-600">
                Upload a CSV with range, resolution, and uncertainty columns.{" "}
                <a className="font-medium text-[var(--brand-text,#92400E)] hover:underline" href="/samples/gage_inventory.csv" download>
                  Download template
                </a>
              </p>
              <form onSubmit={onImport} className="space-y-3">
                <Field label="CSV file">
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    className="block w-full text-xs text-slate-600 file:mr-2 file:cursor-pointer file:rounded-md file:border file:border-slate-200 file:bg-slate-50 file:px-2.5 file:py-1 file:text-xs file:font-medium file:text-slate-700"
                    onChange={(event) => setCsvFile(event.target.files?.[0] ?? null)}
                  />
                </Field>
                <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-600">
                  <input
                    type="checkbox"
                    checked={replace}
                    onChange={(event) => setReplace(event.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 accent-[var(--brand,#D97706)]"
                  />
                  <span>Replace entire crib inventory</span>
                </label>
                <Button type="submit" disabled={!csvFile || busy} className="w-full">
                  <Upload size={13} aria-hidden="true" />
                  <span>{busy ? "Importing…" : "Import CSV"}</span>
                </Button>
              </form>
            </Panel>
          ) : (
            <Alert tone="info">Sign in as Gage Admin to import CSV updates or reseed the calibration catalog.</Alert>
          )}
        </aside>
      </div>
    </div>
  );
}
