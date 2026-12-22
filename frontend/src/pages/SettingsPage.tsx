import { Link } from "react-router-dom";
import { Check, MessageCircle, Smartphone } from "lucide-react";
import { Button, MicroLabel, PageHeader, Panel, Provenance } from "../components/ui";
import { useBrandTheme } from "../lib/brand-theme";

export default function SettingsPage() {
  const { preset, presetId, presets, setBrandPreset } = useBrandTheme();

  return (
    <div className="space-y-5">
      <PageHeader
        title="Workspace settings"
        description="Live white-label tenant theming, PLM/QMS connection profile, and zero-login shop-floor kiosks"
      />

      <div className="flex flex-col gap-6 xl:flex-row xl:items-start">
        {/* Zone B: White-Label Customer Presets */}
        <div className="min-w-0 flex-1 space-y-5">
          <Panel className="p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <MicroLabel>White-label customer presets</MicroLabel>
                <p className="mt-1 text-xs text-slate-500">
                  Switching customer tenant live-updates primary CTAs, active nav highlights, selected table rows, and System of Record metadata.
                </p>
              </div>
              <Provenance>CSS BRAND VARIABLES</Provenance>
            </div>

            <div className="mt-4 grid gap-3 md:grid-cols-3">
              {presets.map((item) => {
                const active = presetId === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setBrandPreset(item.id)}
                    className={`t-press t-focus flex cursor-pointer flex-col justify-between rounded-xl border p-4 text-left ${
                      active
                        ? "border-[var(--brand,#D97706)] bg-[var(--brand-soft,#FEF3C7)]/40"
                        : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50"
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg font-mono-num text-xs font-bold text-white"
                          style={{ backgroundColor: item.brand }}
                        >
                          {item.initials}
                        </span>
                        {active ? (
                          <span className="t-score-pop inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                            <Check size={11} strokeWidth={2.5} aria-hidden="true" />
                            Active
                          </span>
                        ) : (
                          <span className="font-mono-num text-[11px] text-slate-400">{item.brand}</span>
                        )}
                      </div>
                      <p className="mt-3 text-sm font-semibold text-slate-900">{item.name}</p>
                      <p className="mt-0.5 text-xs font-medium text-slate-600">{item.accentLabel}</p>
                      <p className="mt-1.5 text-xs leading-relaxed text-slate-500">{item.description}</p>
                    </div>
                    <p className="mt-3 border-t border-slate-200/70 pt-2.5 font-mono-num text-[11px] text-slate-500">
                      {item.plant} · {item.systemOfRecord}
                    </p>
                  </button>
                );
              })}
            </div>
          </Panel>

          <Panel className="p-5">
            <MicroLabel>Zero-login shop-floor surfaces</MicroLabel>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              Incoming inspectors and line leads can log inspection checks or query released control plans without a desktop login.
            </p>
            <div className="mt-4 flex flex-wrap gap-2.5">
              <Link to="/floor">
                <Button>
                  <Smartphone size={14} aria-hidden="true" />
                  <span>Open floor inspect</span>
                </Button>
              </Link>
              <Link to="/ask">
                <Button variant="secondary">
                  <MessageCircle size={14} aria-hidden="true" />
                  <span>Open ask the plan</span>
                </Button>
              </Link>
            </div>
          </Panel>
        </div>

        {/* Zone C: Active Theme Token Readout */}
        <aside className="w-full shrink-0 xl:w-[360px]">
          <Panel key={preset.id} className="t-panel-swap space-y-3 p-4">
            <Provenance>ACTIVE TENANT TOKENS</Provenance>
            <p className="text-sm font-semibold text-slate-900">{preset.name}</p>
            <p className="text-xs text-slate-500">{preset.systemOfRecord}</p>
            <dl className="divide-y divide-slate-100 border-t border-slate-100 text-xs">
              {[
                { token: "--brand", value: preset.brand },
                { token: "--brand-hover", value: preset.brandHover },
                { token: "--brand-soft", value: preset.brandSoft },
                { token: "--brand-border", value: preset.brandBorder },
                { token: "--brand-text", value: preset.brandText },
              ].map((row) => (
                <div key={row.token} className="flex items-center justify-between py-2">
                  <dt className="font-mono-num text-slate-600">{row.token}</dt>
                  <dd className="flex items-center gap-2 font-mono-num font-semibold text-slate-900">
                    <span
                      className="h-3.5 w-3.5 rounded-full border border-slate-300"
                      style={{ backgroundColor: row.value }}
                      aria-hidden="true"
                    />
                    <span>{row.value}</span>
                  </dd>
                </div>
              ))}
            </dl>
          </Panel>
        </aside>
      </div>
    </div>
  );
}
