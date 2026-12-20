import { FormEvent, useState } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "../auth";

export default function LoginPage() {
  const { user, login } = useAuth();
  const [username, setUsername] = useState("qe");
  const [password, setPassword] = useState("qe-demo");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to="/" replace />;

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await login(username, password);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-paper px-4">
      <form onSubmit={onSubmit} className="w-full max-w-md rounded-lg border border-ink/10 bg-white p-8 shadow-sm">
        <p className="text-xs uppercase tracking-[0.2em] text-teal">Manufacturing Quality</p>
        <h1 className="mt-2 text-2xl font-semibold text-ink">QA-101 sign in</h1>
        <p className="mt-2 text-sm text-slate-600">
          Demo accounts: <span className="font-mono">qe / qe-demo</span> (review) and{" "}
          <span className="font-mono">admin / admin-demo</span> (gage import and reseed).
        </p>
        <label className="mt-6 block text-sm">
          Username
          <input
            className="mt-1 w-full rounded border border-slate-300 px-3 py-2"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            autoComplete="username"
          />
        </label>
        <label className="mt-4 block text-sm">
          Password
          <input
            type="password"
            className="mt-1 w-full rounded border border-slate-300 px-3 py-2"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="current-password"
          />
        </label>
        {error && <p className="mt-4 rounded border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
        <button
          type="submit"
          disabled={busy}
          className="mt-6 w-full rounded bg-teal px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
        >
          {busy ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </div>
  );
}
