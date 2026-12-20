import { FormEvent, useEffect, useState } from "react";
import { api } from "../api";
import { useAuth } from "../auth";
import { GageBadge } from "../components/StatusBadge";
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
      setNotice(
        `Imported ${result.imported}, updated ${result.updated}. Inventory now has ${result.gage_count} gages.`,
      );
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
      setNotice(`Inventory reseeded to ${result.gage_count} catalog gages.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Reseed failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-semibold">Shop gage inventory</h2>
        <p className="mt-1 text-sm text-slate-600">
          Matching uses range coverage, 10:1 capability, and characteristic type. Admins can import CSV or reseed.
        </p>
      </div>

      {isAdmin && (
        <section className="rounded-lg border border-ink/10 bg-white p-5 shadow-sm">
          <h3 className="font-semibold">Refresh inventory</h3>
          <p className="mt-1 text-sm text-slate-600">
            Upload a CSV with gage_id, name, gage_type, units, range_min, range_max, resolution, and uncertainty.
            Sample file:{" "}
            <a className="text-teal hover:underline" href="/samples/gage_inventory.csv" download>
              gage_inventory.csv
            </a>
          </p>
          <form onSubmit={onImport} className="mt-4 flex flex-wrap items-end gap-3">
            <label className="text-sm">
              CSV file
              <input
                type="file"
                accept=".csv,text/csv"
                className="mt-1 block text-sm"
                onChange={(event) => setCsvFile(event.target.files?.[0] ?? null)}
              />
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={replace} onChange={(event) => setReplace(event.target.checked)} />
              Replace entire inventory
            </label>
            <button
              type="submit"
              disabled={!csvFile || busy}
              className="rounded bg-teal px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
            >
              Import CSV
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void onReseed()}
              className="rounded border border-ink/20 px-3 py-2 text-sm font-semibold disabled:opacity-50"
            >
              Reseed catalog
            </button>
          </form>
        </section>
      )}

      <div className="flex flex-wrap gap-3">
        <select
          className="rounded border border-slate-300 bg-white px-3 py-2 text-sm"
          value={gageType}
          onChange={(event) => setGageType(event.target.value)}
        >
          {TYPES.map((value) => (
            <option key={value || "all"} value={value}>
              {typeLabel(value)}
            </option>
          ))}
        </select>
        <select
          className="rounded border border-slate-300 bg-white px-3 py-2 text-sm"
          value={status}
          onChange={(event) => setStatus(event.target.value)}
        >
          {STATUSES.map((value) => (
            <option key={value || "all"} value={value}>
              {value ? value.replace("_", " ") : "All statuses"}
            </option>
          ))}
        </select>
      </div>
      {loading && <p className="text-sm text-slate-600">Loading inventory…</p>}
      {notice && <p className="rounded border border-emerald-200 bg-emerald-50 p-4 text-emerald-900">{notice}</p>}
      {error && <p className="rounded border border-rose-200 bg-rose-50 p-4 text-rose-800">{error}</p>}
      {!loading && gages.length === 0 && <p className="text-sm text-slate-600">No gages match the current filters.</p>}
      {!loading && gages.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-ink/10 bg-white shadow-sm">
          <table className="w-full text-left text-sm">
            <thead className="border-b bg-paper text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-3 py-2">Asset</th>
                <th>Name</th>
                <th>Type</th>
                <th>Range</th>
                <th>Resolution</th>
                <th>Uncertainty</th>
                <th>Cal due</th>
                <th>Location</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {gages.map((gage) => (
                <tr key={gage.id} className="border-b border-slate-100">
                  <td className="px-3 py-2 font-mono text-xs">{gage.gage_id}</td>
                  <td>{gage.name}</td>
                  <td>{typeLabel(gage.gage_type)}</td>
                  <td>
                    {gage.range_min}–{gage.range_max} {gage.units}
                  </td>
                  <td>{gage.resolution}</td>
                  <td>{gage.uncertainty}</td>
                  <td>{gage.calibration_due ?? "—"}</td>
                  <td>{gage.location}</td>
                  <td>
                    <GageBadge status={gage.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
