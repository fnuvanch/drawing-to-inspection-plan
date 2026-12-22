import { FormEvent, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { Alert, Button, Field, MicroLabel, TextInput } from "../components/ui";
import { useAuth } from "../auth";
import { useBrandTheme, type BrandPresetId } from "../lib/brand-theme";

const DEMOS = [
  { username: "qe", password: "qe-demo", label: "Quality engineer", detail: "Upload prints, review flags, release FAIR" },
  { username: "admin", password: "admin-demo", label: "Gage admin", detail: "QE access + CSV crib import & catalog reseed" },
] as const;

export default function LoginPage() {
  const { user, login } = useAuth();
  const { preset, presetId, presets, setBrandPreset } = useBrandTheme();
  const [username, setUsername] = useState("qe");
  const [password, setPassword] = useState("qe-demo");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to="/" replace />;

  async function signIn(nextUser: string, nextPassword: string) {
    setBusy(true);
    setError(null);
    try {
      await login(nextUser, nextPassword);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setBusy(false);
    }
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    await signIn(username, password);
  }

  return (
    <div className="grid min-h-screen bg-[#F8F9FB] lg:grid-cols-[1.1fr_0.9fr]">
      <section className="flex flex-col justify-center border-b border-slate-200 bg-white px-6 py-12 sm:px-10 lg:border-b-0 lg:border-r lg:px-16">
        <div className="max-w-md">
          <div className="flex items-center gap-3">
            <div
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg font-mono-num text-xs font-bold text-white"
              style={{ backgroundColor: "var(--brand, #D97706)" }}
            >
              {preset.initials}
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-900">{preset.name}</p>
              <p className="text-xs text-slate-500">QA-101 · Drawing to Inspection Control Plan</p>
            </div>
          </div>

          <h1 className="mt-8 font-display-serif text-3xl font-normal leading-tight tracking-tight text-slate-900 sm:text-[36px]">
            Turn a ballooned engineering print into a released inspection plan
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-slate-600">
            Rasterize every sheet, extract GD&T callouts with confidence scoring, match calibrated shop gages against the 10:1 rule, and gate AS9102 FAIR export behind human sign-off.
          </p>

          <ol className="mt-8 space-y-2.5 border-t border-slate-200 pt-6 text-xs text-slate-600">
            <li className="flex items-center gap-2.5">
              <span className="font-mono-num font-semibold text-[var(--brand,#D97706)]">01</span>
              <span>Rasterize multi-sheet PDF and PNG engineering prints uncropped</span>
            </li>
            <li className="flex items-center gap-2.5">
              <span className="font-mono-num font-semibold text-[var(--brand,#D97706)]">02</span>
              <span>Extract nominal tolerances, MMC/LMC modifiers, and match gage crib</span>
            </li>
            <li className="flex items-center gap-2.5">
              <span className="font-mono-num font-semibold text-[var(--brand,#D97706)]">03</span>
              <span>Resolve flagged exceptions and export Excel ICP & AS9102 FAIR PDF</span>
            </li>
          </ol>

          <div className="mt-8 flex flex-wrap items-center gap-3 text-xs text-slate-500">
            <span>Shop-floor kiosks:</span>
            <Link className="font-semibold text-[var(--brand-text,#92400E)] hover:underline" to="/floor">
              Incoming inspection
            </Link>
            <span>·</span>
            <Link className="font-semibold text-[var(--brand-text,#92400E)] hover:underline" to="/ask">
              Ask the plan
            </Link>
          </div>
        </div>
      </section>

      <section className="flex items-center justify-center bg-[#F8F9FB] px-4 py-10">
        <form
          onSubmit={onSubmit}
          className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 sm:p-8"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display-serif text-2xl font-normal text-slate-900">Sign in</h2>
              <p className="mt-1 text-xs text-slate-500">Choose a demo role or enter credentials</p>
            </div>
            <select
              value={presetId}
              onChange={(event) => setBrandPreset(event.target.value as BrandPresetId)}
              aria-label="Customer workspace preset"
              className="t-focus h-8 cursor-pointer rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs font-medium text-slate-700"
            >
              {presets.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </div>

          <div className="mt-5 space-y-2">
            <MicroLabel>Quick demo roles</MicroLabel>
            <div className="grid gap-2">
              {DEMOS.map((demo) => (
                <button
                  key={demo.username}
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setUsername(demo.username);
                    setPassword(demo.password);
                    void signIn(demo.username, demo.password);
                  }}
                  className="t-press t-focus flex cursor-pointer items-center justify-between rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-left hover:border-slate-300 hover:bg-slate-50 disabled:opacity-60"
                >
                  <span>
                    <span className="block text-sm font-semibold text-slate-900">{demo.label}</span>
                    <span className="block text-xs text-slate-500">{demo.detail}</span>
                  </span>
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono-num text-[11px] font-medium text-slate-600">
                    {demo.username}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="mt-5 space-y-3.5 border-t border-slate-100 pt-5">
            <Field label="Username">
              <TextInput
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                autoComplete="username"
              />
            </Field>
            <Field label="Password">
              <TextInput
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="current-password"
              />
            </Field>
          </div>

          {error ? (
            <div className="mt-4">
              <Alert tone="error">{error}</Alert>
            </div>
          ) : null}

          <Button type="submit" disabled={busy} className="mt-5 w-full">
            {busy ? "Signing in…" : "Sign in"}
          </Button>
        </form>
      </section>
    </div>
  );
}
