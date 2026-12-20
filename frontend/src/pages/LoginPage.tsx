import { FormEvent, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { Button, Field, TextInput, Alert } from "../components/ui";
import { useAuth } from "../auth";
import { DEFAULT_THEME } from "../theme";

const DEMOS = [
  { username: "qe", password: "qe-demo", label: "Quality engineer", detail: "Upload, review, export" },
  { username: "admin", password: "admin-demo", label: "Gage admin", detail: "CSV import and reseed" },
] as const;

export default function LoginPage() {
  const { user, login } = useAuth();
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
    <div className="grid min-h-screen lg:grid-cols-[1.1fr_0.9fr]">
      <section className="flex flex-col justify-center bg-rail px-6 py-12 sm:px-10 lg:px-16">
        <div className="max-w-md">
          <p className="font-serif text-2xl font-medium text-ink">{DEFAULT_THEME.customerName}</p>
          <p className="mt-1 text-sm text-muted">{DEFAULT_THEME.productName} · Drawing to control plan</p>
          <h1 className="mt-8 font-serif text-[36px] font-medium leading-[1.15] text-ink">
            Turn a shop print into an inspection control plan
          </h1>
          <p className="mt-4 text-sm leading-6 text-secondary">
            Upload the drawing, match shop gages, clear flagged characteristics, then export Excel and PDF.
          </p>
          <ol className="mt-10 space-y-3 text-sm text-secondary">
            <li>1. Rasterize every sheet</li>
            <li>2. Extract characteristics and match gages</li>
            <li>3. Review only the flagged items</li>
          </ol>
          <p className="mt-10 text-sm text-secondary">
            Floor kiosk:{" "}
            <Link className="text-accent hover:underline" to="/floor">
              Incoming inspection
            </Link>
            {" · "}
            <Link className="text-accent hover:underline" to="/ask">
              Ask the plan
            </Link>
          </p>
        </div>
      </section>
      <section className="flex items-center justify-center bg-canvas px-4 py-10">
        <form onSubmit={onSubmit} className="w-full max-w-md rounded-card border border-line bg-surface p-6 shadow-raise sm:p-8">
          <h2 className="font-serif text-2xl font-medium text-ink">Sign in</h2>
          <p className="mt-2 text-sm text-secondary">Use a demo account or enter credentials</p>
          <div className="mt-5 grid gap-2">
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
                className="flex items-center justify-between rounded-control border border-line px-3 py-3 text-left hover:bg-raised disabled:opacity-60"
              >
                <span>
                  <span className="block text-sm font-medium text-ink">{demo.label}</span>
                  <span className="block text-xs text-muted">{demo.detail}</span>
                </span>
                <span className="font-mono text-xs text-muted">{demo.username}</span>
              </button>
            ))}
          </div>
          <div className="mt-6 space-y-4">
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
          <Button type="submit" disabled={busy} className="mt-6 w-full">
            {busy ? "Signing in" : "Sign in"}
          </Button>
        </form>
      </section>
    </div>
  );
}
