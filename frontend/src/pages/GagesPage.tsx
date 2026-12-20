import { FormEvent, useEffect, useState } from "react";
import { api } from "../api";
import { useAuth } from "../auth";
import { GageBadge } from "../components/StatusBadge";
import { Alert, Button, EmptyState, Field, PageHeader, Panel, Select, Skeleton } from "../components/ui";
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

  return (
    <div className="space-y-6">
      <PageHeader
        title="Gage inventory"
        description="Matching uses range coverage, 10:1 capability, and characteristic type. Admins can import CSV or reseed"
      />

      {isAdmin ? (
        <Panel className="p-5">
          <h2 className="text-base font-medium">Refresh inventory</h2>
          <p className="mt-1 text-sm text-secondary">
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
      {!loading && gages.length === 0 ? (
        <EmptyState
          title="No gages match these filters"
          body="Clear the type or status filter, or ask an admin to import the shop inventory"
        />
      ) : null}
      {!loading && gages.length > 0 ? (
        <Panel className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[960px] text-left text-sm">
              <thead className="border-b border-line bg-canvas text-xs text-muted">
                <tr>
                  <th className="px-4 py-3 font-medium">Asset</th>
                  <th className="px-3 py-3 font-medium">Name</th>
                  <th className="px-3 py-3 font-medium">Type</th>
                  <th className="px-3 py-3 font-medium">Range</th>
                  <th className="px-3 py-3 font-medium">Resolution</th>
                  <th className="px-3 py-3 font-medium">Uncertainty</th>
                  <th className="px-3 py-3 font-medium">Cal due</th>
                  <th className="px-3 py-3 font-medium">Location</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {gages.map((gage) => (
                  <tr key={gage.id} className="border-b border-line last:border-0 hover:bg-canvas">
                    <td className="px-4 py-3 font-mono text-xs">{gage.gage_id}</td>
                    <td className="px-3 py-3">{gage.name}</td>
                    <td className="px-3 py-3">{typeLabel(gage.gage_type)}</td>
                    <td className="px-3 py-3 font-mono tabular">
                      {gage.range_min}–{gage.range_max} {gage.units}
                    </td>
                    <td className="px-3 py-3 font-mono tabular">{gage.resolution}</td>
                    <td className="px-3 py-3 font-mono tabular">{gage.uncertainty}</td>
                    <td className="px-3 py-3 font-mono tabular">{gage.calibration_due ?? "—"}</td>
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
