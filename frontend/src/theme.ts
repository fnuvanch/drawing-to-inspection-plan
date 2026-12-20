export type ThemePreset = "copper" | "teal";

export interface CustomerTheme {
  customerName: string;
  productName: string;
  monogram: string;
  preset: ThemePreset;
  accent: string;
  accentHover: string;
  accentSoft: string;
  accentInk: string;
}

const PRESETS: Record<ThemePreset, Omit<CustomerTheme, "customerName" | "productName" | "monogram" | "preset">> = {
  copper: {
    accent: "#c45c26",
    accentHover: "#a34a1c",
    accentSoft: "#f8ede4",
    accentInk: "#7a3410",
  },
  teal: {
    accent: "#0f6e6b",
    accentHover: "#0b5553",
    accentSoft: "#e4f3f2",
    accentInk: "#0a4a48",
  },
};

const STORAGE_KEY = "qa101_theme_preset";

export const DEFAULT_THEME: CustomerTheme = {
  customerName: "Acme Motion Systems",
  productName: "QA-101",
  monogram: "AM",
  preset: "copper",
  ...PRESETS.copper,
};

export function isThemePreset(value: string): value is ThemePreset {
  return value === "copper" || value === "teal";
}

export function themeForPreset(preset: ThemePreset): CustomerTheme {
  return {
    ...DEFAULT_THEME,
    preset,
    ...PRESETS[preset],
  };
}

export function readStoredPreset(): ThemePreset {
  const stored = localStorage.getItem(STORAGE_KEY);
  if (stored && isThemePreset(stored)) return stored;
  return DEFAULT_THEME.preset;
}

export function applyTheme(theme: CustomerTheme): void {
  const root = document.documentElement;
  root.style.setProperty("--accent", theme.accent);
  root.style.setProperty("--accent-hover", theme.accentHover);
  root.style.setProperty("--accent-soft", theme.accentSoft);
  root.style.setProperty("--accent-ink", theme.accentInk);
  root.dataset.theme = theme.preset;
}

export function persistPreset(preset: ThemePreset): void {
  localStorage.setItem(STORAGE_KEY, preset);
}

export function initialsFor(name: string): string {
  const parts = name
    .split(/\s+/)
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length === 0) return "QA";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
}
