import { NavLink, Outlet, useLocation } from "react-router-dom";
import { useEffect, useState } from "react";
import {
  ClipboardCheck,
  FileSpreadsheet,
  LayoutDashboard,
  Menu,
  MessageCircle,
  Ruler,
  Settings,
  Smartphone,
  Upload,
  X,
} from "lucide-react";
import { api } from "../api";
import { useAuth } from "../auth";
import { DEFAULT_THEME, initialsFor } from "../theme";
import type { Health } from "../types";
import { userRoleLabel } from "../types";
import { MicroLabel } from "./ui";

const NAV = [
  { to: "/", label: "Shop desk", icon: LayoutDashboard },
  { to: "/upload", label: "Upload drawing", icon: Upload },
  { to: "/review", label: "Review queue", icon: ClipboardCheck },
  { to: "/gages", label: "Gage inventory", icon: Ruler },
  { to: "/plans", label: "Control plan", icon: FileSpreadsheet },
  { to: "/floor", label: "Floor inspect", icon: Smartphone },
  { to: "/ask", label: "Ask the plan", icon: MessageCircle },
  { to: "/settings", label: "Settings", icon: Settings },
] as const;

function safeRole(role: string): string {
  try {
    return userRoleLabel(role);
  } catch {
    return role;
  }
}

function formatSync(value: string | null | undefined): string {
  if (!value) return "No drawings processed yet";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Last process recorded";
  return `Last process · ${date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`;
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
              `flex h-10 items-center gap-2.5 rounded-control px-2.5 text-sm transition-colors duration-150 ${
                isActive ? "bg-accent text-white" : "text-secondary hover:bg-accent-soft hover:text-ink"
              }`
            }
          >
            {({ isActive }) => (
              <>
                <Icon size={16} strokeWidth={1.75} className={`shrink-0 ${isActive ? "text-white" : "text-muted"}`} aria-hidden="true" />
                <span className="flex-1">{item.label}</span>
                {item.to === "/review" && queueCount > 0 ? (
                  <span className={`font-mono text-xs tabular ${isActive ? "text-white" : "text-accent"}`}>{queueCount}</span>
                ) : null}
              </>
            )}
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
  }, [location.pathname]);

  useEffect(() => {
    api
      .reviewQueue()
      .then((items) => setQueueCount(items.length))
      .catch(() => setQueueCount(0));
  }, [location.pathname]);

  const dbLabel = health?.database === "postgres" ? "Postgres gage crib" : "SQLite gage crib";
  const visionLabel = health ? `${health.vision_mode} vision` : healthError ? "API offline" : "Checking API";

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-control focus:bg-surface focus:px-3 focus:py-2"
      >
        Skip to content
      </a>
      <div className="flex min-h-screen">
        <aside className="sticky top-0 hidden h-screen w-[260px] shrink-0 flex-col border-r border-line bg-rail px-3 py-4 lg:flex">
          <div className="px-2.5">
            <p className="font-serif text-lg font-medium text-ink">{DEFAULT_THEME.customerName}</p>
            <p className="mt-1 text-xs leading-4 text-muted">{DEFAULT_THEME.productName} · Drawing to control plan</p>
          </div>
          <div className="mt-6 flex-1 overflow-y-auto">
            <NavItems queueCount={queueCount} />
          </div>
          <div className="mt-4 rounded-card border border-line bg-surface px-3 py-3">
            <MicroLabel>System of record</MicroLabel>
            <p className="mt-2 text-sm font-medium text-ink">{dbLabel}</p>
            <p className="mt-1 text-xs text-secondary">{visionLabel}</p>
            <p className="mt-1 font-mono text-xs tabular text-muted">
              {health?.drawing_count ?? 0} drawings · {health?.gage_count ?? 0} gages
            </p>
            <p className="mt-1 text-xs text-muted">{formatSync(health?.last_processed_at)}</p>
          </div>
          {user ? (
            <div className="mt-3 flex items-center gap-3 rounded-card border border-line bg-surface px-3 py-3">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-accent-soft text-xs font-semibold text-accent-ink">
                {initialsFor(user.display_name)}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-ink">{user.display_name}</p>
                <p className="truncate text-xs text-muted">{safeRole(user.role)}</p>
              </div>
              <button type="button" className="text-xs text-secondary hover:text-ink" onClick={logout}>
                Log out
              </button>
            </div>
          ) : null}
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex h-14 items-center justify-between border-b border-line bg-surface px-4 lg:hidden">
            <div>
              <p className="text-sm font-medium">{DEFAULT_THEME.customerName}</p>
              <p className="font-mono text-xs text-muted">{DEFAULT_THEME.productName}</p>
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
                <button type="button" className="mt-3 px-2.5 text-sm text-secondary" onClick={logout}>
                  Log out
                </button>
              ) : null}
            </div>
          ) : null}
          <main id="main" className="min-w-0 flex-1 overflow-y-auto px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
            <Outlet />
          </main>
        </div>
      </div>
    </div>
  );
}
