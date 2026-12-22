import { NavLink, Outlet, useLocation } from "react-router-dom";
import { useCallback, useEffect, useState } from "react";
import {
  ClipboardCheck,
  FileSpreadsheet,
  LayoutDashboard,
  LogOut,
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
import { initialsFor, useBrandTheme, type BrandPresetId } from "../lib/brand-theme";
import type { Health } from "../types";
import { userRoleLabel } from "../types";
import { MicroLabel } from "./ui";

export const REFRESH_EVENT = "qa101:refresh";

const NAV = [
  { to: "/", label: "Shop desk", icon: LayoutDashboard },
  { to: "/upload", label: "Upload drawing", icon: Upload },
  { to: "/review", label: "Review queue", icon: ClipboardCheck },
  { to: "/plans", label: "Control plan", icon: FileSpreadsheet },
  { to: "/gages", label: "Gage crib", icon: Ruler },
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
  if (!value) return "Awaiting first print";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Synced";
  return `Synced ${date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`;
}

function NavItems({
  queueCount,
  onNavigate,
}: {
  queueCount: number;
  onNavigate?: () => void;
}) {
  return (
    <nav className="flex flex-col gap-0.5" aria-label="Primary">
      {NAV.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === "/"}
            onClick={onNavigate}
            className={({ isActive }) =>
              `t-press t-focus flex h-9 cursor-pointer items-center gap-2.5 rounded-r-lg border-l-[2.5px] pl-2.5 pr-2.5 text-sm ${
                isActive
                  ? "border-l-[var(--brand,#D97706)] bg-[var(--brand-soft,#FEF3C7)]/70 font-medium text-[var(--brand-text,#92400E)]"
                  : "border-l-transparent text-slate-600 hover:bg-slate-50 hover:text-slate-900"
              }`
            }
          >
            {({ isActive }) => (
              <>
                <Icon
                  size={15}
                  strokeWidth={isActive ? 2 : 1.75}
                  className={`shrink-0 ${isActive ? "text-[var(--brand,#D97706)]" : "text-slate-400"}`}
                  aria-hidden="true"
                />
                <span className="flex-1 truncate">{item.label}</span>
                {item.to === "/review" && queueCount > 0 ? (
                  <span
                    className={`rounded-full px-1.5 py-0.5 font-mono-num text-[11px] font-semibold leading-none ${
                      isActive
                        ? "bg-[var(--brand,#D97706)] text-white"
                        : "border border-amber-200 bg-amber-50 text-amber-800"
                    }`}
                  >
                    {queueCount}
                  </span>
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
  const { preset, presetId, presets, setBrandPreset } = useBrandTheme();
  const location = useLocation();
  const [health, setHealth] = useState<Health | null>(null);
  const [healthError, setHealthError] = useState(false);
  const [queueCount, setQueueCount] = useState(0);
  const [featureCount, setFeatureCount] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);

  const loadSidebarTelemetry = useCallback(() => {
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

    api
      .reviewQueue()
      .then((items) => setQueueCount(items.length))
      .catch(() => setQueueCount(0));

    api
      .drawings()
      .then((rows) => {
        const totalFeatures = rows.reduce((sum, row) => sum + (row.feature_count || 0), 0);
        setFeatureCount(totalFeatures);
      })
      .catch(() => setFeatureCount(0));
  }, []);

  useEffect(() => {
    loadSidebarTelemetry();
  }, [location.pathname, loadSidebarTelemetry]);

  useEffect(() => {
    function handleRefresh() {
      loadSidebarTelemetry();
    }
    window.addEventListener(REFRESH_EVENT, handleRefresh);
    return () => window.removeEventListener(REFRESH_EVENT, handleRefresh);
  }, [loadSidebarTelemetry]);

  const visionLabel = health ? `${health.vision_mode} vision` : healthError ? "API offline" : "Checking API";

  const sidebarBody = (onNavigate?: () => void) => (
    <div className="flex h-full flex-col justify-between">
      <div>
        {/* Brand Header */}
        <div className="flex items-center gap-2.5 px-1">
          <div
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg font-mono-num text-xs font-bold text-white"
            style={{ backgroundColor: "var(--brand, #D97706)" }}
          >
            {preset.initials}
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-slate-900">{preset.name}</p>
            <p className="truncate text-[11px] text-slate-500">QA-101 · Control Plan</p>
          </div>
        </div>

        {/* Live White-Label Tenant Switcher */}
        <div className="mt-3 px-1">
          <label className="block">
            <span className="sr-only">Customer workspace tenant</span>
            <select
              value={presetId}
              onChange={(event) => setBrandPreset(event.target.value as BrandPresetId)}
              aria-label="Switch customer tenant"
              className="t-focus h-8 w-full cursor-pointer rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-700 hover:border-slate-300"
            >
              {presets.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name} · {item.plant}
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Primary Navigation */}
        <div className="mt-5">
          <NavItems queueCount={queueCount} onNavigate={onNavigate} />
        </div>
      </div>

      {/* Bottom-Pinned System of Record + User Profile */}
      <div className="mt-4 space-y-2.5">
        <div className="rounded-lg border border-slate-200 bg-slate-50/80 p-3">
          <div className="flex items-center justify-between gap-2">
            <MicroLabel>System of record</MicroLabel>
            <span
              className={`h-2 w-2 rounded-full ${healthError ? "bg-rose-500" : "bg-emerald-500"}`}
              title={healthError ? "API offline" : "Connected"}
            />
          </div>
          <p className="mt-1.5 text-xs font-semibold text-slate-900">{preset.systemOfRecord}</p>
          <p className="mt-0.5 text-[11px] text-slate-600">
            {preset.plant} · {visionLabel}
          </p>
          <p className="mt-1.5 font-mono-num text-[11px] text-slate-500">
            {health?.drawing_count ?? 0} dwgs · {featureCount} chars · {health?.gage_count ?? 0} gages
          </p>
          <p className="mt-0.5 font-mono-num text-[10px] text-slate-400">{formatSync(health?.last_processed_at)}</p>
        </div>

        {user ? (
          <div className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-white px-2.5 py-2">
            <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--brand-soft,#FEF3C7)] font-mono-num text-[11px] font-semibold text-[var(--brand-text,#92400E)]">
              {initialsFor(user.display_name)}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-slate-900">{user.display_name}</p>
              <p className="truncate text-[11px] text-slate-500">{safeRole(user.role)}</p>
            </div>
            <button
              type="button"
              onClick={logout}
              title="Log out"
              aria-label="Log out"
              className="t-press t-focus inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <LogOut size={14} strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F8F9FB] text-slate-900">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-white focus:px-3 focus:py-2 focus:text-sm focus:shadow-md"
      >
        Skip to content
      </a>

      <div className="flex min-h-screen">
        {/* Zone A: Fixed 240px Left Sidebar on lg+ */}
        <aside className="sticky top-0 hidden h-screen w-[240px] shrink-0 flex-col border-r border-slate-200 bg-white px-3 py-4 lg:flex">
          {sidebarBody()}
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          {/* Mobile Top Bar */}
          <header className="flex h-14 items-center justify-between border-b border-slate-200 bg-white px-4 lg:hidden">
            <div className="flex items-center gap-2.5">
              <div
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md font-mono-num text-[11px] font-bold text-white"
                style={{ backgroundColor: "var(--brand, #D97706)" }}
              >
                {preset.initials}
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-900">{preset.name}</p>
                <p className="font-mono-num text-[10px] text-slate-500">QA-101 · {preset.plant}</p>
              </div>
            </div>
            <button
              type="button"
              className="t-press t-focus inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100"
              aria-expanded={menuOpen}
              aria-controls="mobile-nav"
              onClick={() => setMenuOpen((open) => !open)}
            >
              {menuOpen ? <X size={18} strokeWidth={1.75} /> : <Menu size={18} strokeWidth={1.75} />}
              <span className="sr-only">{menuOpen ? "Close menu" : "Open menu"}</span>
            </button>
          </header>

          {/* Mobile Slide-Over Sidebar */}
          {menuOpen ? (
            <div className="fixed inset-0 z-40 flex lg:hidden">
              <div
                className="t-backdrop-in fixed inset-0 bg-slate-900/35"
                onClick={() => setMenuOpen(false)}
                aria-hidden="true"
              />
              <div
                id="mobile-nav"
                className="t-drawer-in relative z-10 flex h-full w-[260px] max-w-[85vw] flex-col border-r border-slate-200 bg-white px-3 py-4 shadow-xl"
              >
                {sidebarBody(() => setMenuOpen(false))}
              </div>
            </div>
          ) : null}

          <main id="main" className="min-w-0 flex-1 overflow-y-auto">
            <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8">
              <Outlet />
            </div>
          </main>
        </div>
      </div>
    </div>
  );
}
