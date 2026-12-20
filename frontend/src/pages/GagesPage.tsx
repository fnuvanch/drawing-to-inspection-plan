import { FormEvent, useEffect, useMemo, useState } from "react";
import { api } from "../api";
import { useAuth } from "../auth";
import { PlainEnglishBar } from "../components/PlainEnglishBar";
import { GageBadge } from "../components/StatusBadge";
import { Alert, Button, EmptyState, Field, KpiStrip, PageHeader, Panel, SectionHead, Select, Skeleton, TextInput } from "../components/ui";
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
  if (!value) return "All types";
  try {
    return gageTypeLabel(value);
  } catch {
    return value;
  }
}

function statusLabel(value: string): string {
  if (!value) return "All statuses";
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
      setGages(await api.gages({ gage_type: gageType || undefined, status: status || undefined }));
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
      const haystack = `${gage.gage_id} ${gage.name} ${gage.location}`.toLowerCase();
      if (search && !haystack.includes(search.toLowerCase())) return false;
      if (!parsed) return true;
      if (parsed.calOverdue && gage.status !== "cal_overdue") return false;
      if (parsed.search && !haystack.includes(parsed.search)) return false;
      return true;
    });
  }, [gages, parsed, search]);

  async function onImport(event: FormEvent) {
    event.preventDefault();
    if (!csvFile) return;
    setBusy(true);
    setNotice(null);
    try {
      const result = await api.importGages(csvFile, replace);
      setNotice(`Imported ${result.imported}, updated ${result.updated}. Inventory now has ${result.gage_count} gages`);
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
      setNotice(`Inventory reseeded to ${result.gage_count} catalog gages`);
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
    <div className="space-y-6">
      <PageHeader
        title="Gage inventory"
        description="Matching uses range coverage, 10:1 capability, and characteristic type"
        search={
          <TextInput
            className="w-56"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search gages"
            aria-label="Search gages"
          />
        }
        primary={
          isAdmin ? (
            <Button type="button" disabled={busy} onClick={() => void onReseed()}>
              Reseed catalog
            </Button>
          ) : undefined
        }
      />

      <KpiStrip
        items={[
          { label: "Gages in crib", value: String(gages.length), note: "Filtered inventory count" },
          { label: "Available", value: String(available), note: "Ready for matching" },
          { label: "Cal overdue", value: String(overdue), note: "Do not use on CTQ" },
          { label: "Locations", value: String(new Set(gages.map((gage) => gage.location)).size), note: "Crib drawers and benches" },
        ]}
      />

      <PlainEnglishBar onApply={setParsed} />

      {isAdmin ? (
        <Panel className="p-5">
          <p className="micro">Refresh inventory</p>
          <p className="mt-2 text-sm text-secondary">
            Upload a CSV with gage_id, name, gage_type, units, range_min, range_max, resolution, and uncertainty.
            Sample file:{" "}
            <a className="text-accent hover:underline" href="/samples/gage_inventory.csv" download>
              gage_inventory.csv
            </a>
          </p>
          <form onSubmit={onImport} className="mt-4 flex flex-wrap items-end gap-3">
            <Field label="CSV file">
              <input
                type="file"
                accept=".csv,text/csv"
                className="block text-sm"
                onChange={(event) => setCsvFile(event.target.files?.[0] ?? null)}
              />
            </Field>
            <label className="flex h-10 items-center gap-2 text-sm text-secondary">
              <input type="checkbox" checked={replace} onChange={(event) => setReplace(event.target.checked)} />
              Replace entire inventory
            </label>
            <Button type="submit" disabled={!csvFile || busy}>
              Import CSV
            </Button>
            <Button type="button" variant="secondary" disabled={busy} onClick={() => void onReseed()}>
              Reseed catalog
            </Button>
          </form>
        </Panel>
      ) : (
        <Alert tone="info">CSV import and catalog reseed are available when signed in as admin</Alert>
      )}

      <div className="flex flex-wrap gap-3">
        <Select className="w-48" value={gageType} onChange={(event) => setGageType(event.target.value)} aria-label="Filter by gage type">
          {TYPES.map((value) => (
            <option key={value || "all"} value={value}>
              {typeLabel(value)}
            </option>
          ))}
        </Select>
        <Select className="w-48" value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Filter by calibration status">
          {STATUSES.map((value) => (
            <option key={value || "all"} value={value}>
              {statusLabel(value)}
            </option>
          ))}
        </Select>
      </div>
      {loading ? <Skeleton className="h-64 w-full" /> : null}
      {notice ? <Alert tone="good">{notice}</Alert> : null}
      {error ? <Alert tone="error">{error}</Alert> : null}
      {!loading && visible.length === 0 ? (
        <EmptyState
          title="No gages match these filters"
          body="Clear the type or status filter, or ask an admin to import the shop inventory"
        />
      ) : null}
      {!loading && visible.length > 0 ? (
        <Panel className="overflow-hidden">
          <SectionHead title="Crib register" hint="From gage crib" />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[960px] text-left text-sm">
              <thead className="border-b border-line bg-raised">
                <tr>
                  <th className="micro px-4 py-3">Asset</th>
                  <th className="micro px-3 py-3">Name</th>
                  <th className="micro px-3 py-3">Type</th>
                  <th className="micro px-3 py-3">Range</th>
                  <th className="micro px-3 py-3">Resolution</th>
                  <th className="micro px-3 py-3">Uncertainty</th>
                  <th className="micro px-3 py-3">Cal due</th>
                  <th className="micro px-3 py-3">Location</th>
                  <th className="micro px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((gage) => (
                  <tr
                    key={gage.id}
                    onClick={() => setSelectedId(gage.id)}
                    className={`cursor-pointer border-b border-line last:border-0 ${
                      selectedId === gage.id ? "border-l-4 border-l-accent bg-accent-soft/60" : "hover:bg-raised"
                    }`}
                  >
                    <td className="px-4 py-3 font-mono text-xs">{gage.gage_id}</td>
                    <td className="px-3 py-3">{gage.name}</td>
                    <td className="px-3 py-3">{typeLabel(gage.gage_type)}</td>
                    <td className="px-3 py-3 font-mono tabular">
                      {gage.range_min}–{gage.range_max} {gage.units}
                    </td>
                    <td className="px-3 py-3 font-mono tabular">{gage.resolution}</td>
                    <td className="px-3 py-3 font-mono tabular">{gage.uncertainty}</td>
                    <td className={`px-3 py-3 font-mono tabular ${gage.status === "cal_overdue" ? "font-semibold text-bad" : ""}`}>
                      {gage.calibration_due ?? "—"}
                    </td>
                    <td className="px-3 py-3">{gage.location}</td>
                    <td className="px-4 py-3">
                      <GageBadge status={gage.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      ) : null}
    </div>
  );
}
