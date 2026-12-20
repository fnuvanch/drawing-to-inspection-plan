import { NavLink, Outlet } from "react-router-dom";
import { useEffect, useState } from "react";
import { api } from "../api";
import { useAuth } from "../auth";
import type { Health } from "../types";
import { userRoleLabel } from "../types";

const NAV = [
  { to: "/", label: "Dashboard" },
  { to: "/upload", label: "Upload Drawing" },
  { to: "/review", label: "Review Queue" },
  { to: "/gages", label: "Gage Inventory" },
  { to: "/plans", label: "Control Plan" },
];

function safeRole(role: string): string {
  try {
    return userRoleLabel(role);
  } catch {
    return role;
  }
}

export default function Layout() {
  const { user, logout } = useAuth();
  const [health, setHealth] = useState<Health | null>(null);
  const [healthError, setHealthError] = useState(false);

  useEffect(() => {
    api
      .health()
      .then((data) => {
        setHealth(data);
        setHealthError(false);
      })
      .catch(() => {
        setHealth(null);
        setHealthError(true);
      });
  }, []);

  return (
    <div className="min-h-screen bg-paper text-ink">
      <header className="border-b border-ink/10 bg-ink text-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-teal-200">Manufacturing Quality</p>
            <h1 className="text-xl font-semibold">QA-101 Drawing to Control Plan</h1>
          </div>
          <div className="text-right text-xs text-slate-200">
            {health ? (
              <>
                <div>Vision: {health.vision_mode}{health.live_vision_available ? " (live ready)" : ""}</div>
                <div>
                  {health.database} · {health.gage_count} gages
                </div>
              </>
            ) : healthError ? (
              <div>API offline</div>
            ) : (
              <div>Checking API…</div>
            )}
            {user && (
              <div className="mt-2 flex items-center justify-end gap-3">
                <span>
                  {user.display_name} · {safeRole(user.role)}
                </span>
                <button className="rounded border border-white/30 px-2 py-1 hover:bg-white/10" onClick={logout}>
                  Log out
                </button>
              </div>
            )}
          </div>
        </div>
        <nav className="mx-auto flex max-w-7xl gap-1 px-4 pb-3">
          {NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === "/"}
              className={({ isActive }) =>
                `rounded px-3 py-1.5 text-sm ${
                  isActive ? "bg-teal text-white" : "text-slate-200 hover:bg-white/10"
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
      </header>
      <main className="mx-auto max-w-7xl px-6 py-8">
        <Outlet />
      </main>
    </div>
  );
}
