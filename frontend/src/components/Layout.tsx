import { NavLink, Outlet, useLocation } from "react-router-dom";
import { useEffect, useState } from "react";
import {
  ClipboardCheck,
  FileSpreadsheet,
  LayoutDashboard,
  Menu,
  Ruler,
  Upload,
  X,
} from "lucide-react";
import { api } from "../api";
import { useAuth } from "../auth";
import type { Health } from "../types";
import { userRoleLabel } from "../types";

const NAV = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard },
  { to: "/upload", label: "Upload drawing", icon: Upload },
  { to: "/review", label: "Review queue", icon: ClipboardCheck },
  { to: "/gages", label: "Gage inventory", icon: Ruler },
  { to: "/plans", label: "Control plan", icon: FileSpreadsheet },
] as const;

function safeRole(role: string): string {
  try {
    return userRoleLabel(role);
  } catch {
    return role;
  }
}

function NavItems({
  queueCount,
  onNavigate,
}: {
  queueCount: number;
  onNavigate?: () => void;
}) {
  return (
    <nav className="flex flex-col gap-1" aria-label="Primary">
      {NAV.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === "/"}
            onClick={onNavigate}
            className={({ isActive }) =>
              `flex h-9 items-center gap-2.5 rounded-control px-2.5 text-sm transition-colors duration-150 ${
                isActive ? "bg-surface text-ink shadow-raise" : "text-secondary hover:bg-surface/70 hover:text-ink"
              }`
            }
          >
            <Icon size={16} strokeWidth={1.5} className="shrink-0 text-muted" aria-hidden="true" />
            <span className="flex-1">{item.label}</span>
            {item.to === "/review" && queueCount > 0 ? (
              <span className="font-mono text-xs tabular text-stamp">{queueCount}</span>
            ) : null}
          </NavLink>
        );
      })}
    </nav>
  );
}

export default function Layout() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const [health, setHealth] = useState<Health | null>(null);
  const [healthError, setHealthError] = useState(false);
  const [queueCount, setQueueCount] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);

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

  useEffect(() => {
    api
      .reviewQueue()
      .then((items) => setQueueCount(items.length))
      .catch(() => setQueueCount(0));
  }, [location.pathname]);

  const healthLabel = health
    ? `${health.vision_mode} vision · ${health.gage_count} gages`
    : healthError
      ? "API offline"
      : "Checking API";

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-control focus:bg-surface focus:px-3 focus:py-2"
      >
        Skip to content
      </a>
      <div className="flex min-h-screen">
        <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-line bg-rail px-3 py-4 lg:flex">
          <div className="px-2.5">
            <p className="text-base font-medium text-ink">QA-101</p>
            <p className="mt-1 text-xs leading-4 text-muted">Drawing to control plan</p>
          </div>
          <div className="mt-6 flex-1">
            <NavItems queueCount={queueCount} />
          </div>
          <div className="border-t border-line px-2.5 pt-4">
            <p className="font-mono text-xs text-muted">{healthLabel}</p>
            {user ? (
              <div className="mt-3">
                <p className="text-sm text-ink">{user.display_name}</p>
                <p className="text-xs text-muted">{safeRole(user.role)}</p>
                <button
                  type="button"
                  className="mt-3 text-sm text-secondary underline-offset-2 hover:text-ink hover:underline"
                  onClick={logout}
                >
                  Log out
                </button>
              </div>
            ) : null}
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex h-14 items-center justify-between border-b border-line bg-surface px-4 lg:hidden">
            <div>
              <p className="text-sm font-medium">QA-101</p>
              <p className="font-mono text-xs text-muted">{healthLabel}</p>
            </div>
            <button
              type="button"
              className="inline-flex h-10 w-10 items-center justify-center rounded-control text-ink hover:bg-raised"
              aria-expanded={menuOpen}
              aria-controls="mobile-nav"
              onClick={() => setMenuOpen((open) => !open)}
            >
              {menuOpen ? <X size={18} strokeWidth={1.5} /> : <Menu size={18} strokeWidth={1.5} />}
              <span className="sr-only">{menuOpen ? "Close menu" : "Open menu"}</span>
            </button>
          </header>
          {menuOpen ? (
            <div id="mobile-nav" className="border-b border-line bg-rail px-3 py-3 lg:hidden">
              <NavItems queueCount={queueCount} onNavigate={() => setMenuOpen(false)} />
              {user ? (
                <button
                  type="button"
                  className="mt-3 px-2.5 text-sm text-secondary"
                  onClick={logout}
                >
                  Log out
                </button>
              ) : null}
            </div>
          ) : null}
          <main id="main" className="mx-auto w-full max-w-app flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
            <Outlet />
          </main>
        </div>
      </div>
    </div>
  );
}
