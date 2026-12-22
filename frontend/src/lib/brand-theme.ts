import { useCallback, useEffect, useState } from "react";

export type BrandPresetId = "current-tools" | "granite-flow" | "apex-precision";

export interface BrandPreset {
  id: BrandPresetId;
  name: string;
  initials: string;
  plant: string;
  systemOfRecord: string;
  accentLabel: string;
  description: string;
  brand: string;
  brandHover: string;
  brandSoft: string;
  brandBorder: string;
  brandText: string;
}

export const BRAND_PRESETS: readonly BrandPreset[] = [
  {
    id: "current-tools",
    name: "Current Tools",
    initials: "CT",
    plant: "Plant 04",
    systemOfRecord: "Windchill + Epicor QMS",
    accentLabel: "Industrial Amber",
    description: "Precision tooling & hydraulic assemblies · AS9102 Rev C",
    brand: "#D97706",
    brandHover: "#B45309",
    brandSoft: "#FEF3C7",
    brandBorder: "#FDE68A",
    brandText: "#92400E",
  },
  {
    id: "granite-flow",
    name: "Granite Flow Controls",
    initials: "GF",
    plant: "Plant 02",
    systemOfRecord: "Windchill + JobBOSS QMS",
    accentLabel: "Precision Crimson",
    description: "High-pressure manifolds & valve bodies · AIAG PPAP",
    brand: "#BE123C",
    brandHover: "#9F1239",
    brandSoft: "#FFE4E6",
    brandBorder: "#FECDD3",
    brandText: "#9F1239",
  },
  {
    id: "apex-precision",
    name: "Apex Precision",
    initials: "AP",
    plant: "Plant 07",
    systemOfRecord: "Teamcenter + Epicor QMS",
    accentLabel: "Metrology Cobalt",
    description: "Aerospace spindles & CNC housings · ISO 13485 / AS9102",
    brand: "#1D4ED8",
    brandHover: "#1E40AF",
    brandSoft: "#DBEAFE",
    brandBorder: "#BFDBFE",
    brandText: "#1E40AF",
  },
] as const;

export const DEFAULT_BRAND_PRESET_ID: BrandPresetId = "current-tools";
export const BRAND_STORAGE_KEY = "qa101:brand-preset";
export const BRAND_CHANGE_EVENT = "qa101:brand-change";

export function isBrandPresetId(value: string | null | undefined): value is BrandPresetId {
  return value === "current-tools" || value === "granite-flow" || value === "apex-precision";
}

export function getBrandPreset(id: BrandPresetId): BrandPreset {
  return BRAND_PRESETS.find((preset) => preset.id === id) ?? BRAND_PRESETS[0];
}

export function getStoredBrandPresetId(): BrandPresetId {
  if (typeof window === "undefined") return DEFAULT_BRAND_PRESET_ID;
  try {
    const raw = window.localStorage.getItem(BRAND_STORAGE_KEY);
    if (isBrandPresetId(raw)) return raw;
  } catch {
    /* ignore storage failures */
  }
  return DEFAULT_BRAND_PRESET_ID;
}

export function applyBrandTheme(id: BrandPresetId): BrandPreset {
  const preset = getBrandPreset(id);
  if (typeof document !== "undefined") {
    const root = document.documentElement;
    root.style.setProperty("--brand", preset.brand);
    root.style.setProperty("--brand-hover", preset.brandHover);
    root.style.setProperty("--brand-soft", preset.brandSoft);
    root.style.setProperty("--brand-border", preset.brandBorder);
    root.style.setProperty("--brand-text", preset.brandText);
    // Keep legacy accent variables mirrored so utility classes stay synchronized.
    root.style.setProperty("--accent", preset.brand);
    root.style.setProperty("--accent-hover", preset.brandHover);
    root.style.setProperty("--accent-soft", preset.brandSoft);
    root.style.setProperty("--accent-ink", preset.brandText);
    root.dataset.brand = preset.id;
  }
  return preset;
}

export function setStoredBrandPresetId(id: BrandPresetId): BrandPreset {
  const preset = applyBrandTheme(id);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(BRAND_STORAGE_KEY, preset.id);
    } catch {
      /* ignore storage failures */
    }
    window.dispatchEvent(new CustomEvent<BrandPresetId>(BRAND_CHANGE_EVENT, { detail: preset.id }));
  }
  return preset;
}

export function useBrandTheme() {
  const [presetId, setPresetId] = useState<BrandPresetId>(() => getStoredBrandPresetId());

  useEffect(() => {
    applyBrandTheme(presetId);
  }, [presetId]);

  useEffect(() => {
    function handleBrandChange(event: Event) {
      const custom = event as CustomEvent<BrandPresetId>;
      if (isBrandPresetId(custom.detail)) {
        setPresetId(custom.detail);
      } else {
        setPresetId(getStoredBrandPresetId());
      }
    }
    function handleStorage(event: StorageEvent) {
      if (event.key === BRAND_STORAGE_KEY && isBrandPresetId(event.newValue)) {
        setPresetId(event.newValue);
      }
    }
    window.addEventListener(BRAND_CHANGE_EVENT, handleBrandChange);
    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener(BRAND_CHANGE_EVENT, handleBrandChange);
      window.removeEventListener("storage", handleStorage);
    };
  }, []);

  const setBrandPreset = useCallback((next: BrandPresetId) => {
    setStoredBrandPresetId(next);
    setPresetId(next);
  }, []);

  return {
    presetId,
    preset: getBrandPreset(presetId),
    presets: BRAND_PRESETS,
    setBrandPreset,
  };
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
