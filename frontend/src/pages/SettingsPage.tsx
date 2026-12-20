import { useState } from "react";
import { Link } from "react-router-dom";
import { Button, MicroLabel, PageHeader, Panel } from "../components/ui";
import { applyTheme, persistPreset, readStoredPreset, themeForPreset, type ThemePreset } from "../theme";

const PRESETS: { id: ThemePreset; label: string; detail: string }[] = [
  { id: "copper", label: "Acme copper", detail: "Default industrial accent for Acme Motion Systems" },
  { id: "teal", label: "Shop teal", detail: "Alternate white-label accent" },
];

export default function SettingsPage() {
  const [preset, setPreset] = useState<ThemePreset>(readStoredPreset());

  function choose(next: ThemePreset) {
    setPreset(next);
    persistPreset(next);
    applyTheme(themeForPreset(next));
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings"
        description="White-label accent, kiosk links, and shop-floor surfaces"
      />
      <Panel className="p-5">
        <MicroLabel>Customer accent</MicroLabel>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {PRESETS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => choose(item.id)}
              className={`rounded-card border px-4 py-4 text-left ${
                preset === item.id ? "border-accent bg-accent-soft" : "border-line hover:bg-raised"
              }`}
            >
              <p className="text-sm font-medium text-ink">{item.label}</p>
              <p className="mt-1 text-xs text-muted">{item.detail}</p>
            </button>
          ))}
        </div>
      </Panel>
      <Panel className="p-5">
        <MicroLabel>Zero-login surfaces</MicroLabel>
        <p className="mt-3 text-sm text-secondary">
          Floor inspectors can open these routes without signing in. Results stay on this demo database.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link to="/floor">
            <Button>Open floor inspect</Button>
          </Link>
          <Link to="/ask">
            <Button variant="secondary">Open ask the plan</Button>
          </Link>
        </div>
      </Panel>
    </div>
  );
}
