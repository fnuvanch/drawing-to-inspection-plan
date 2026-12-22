/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        canvas: "#F8F9FB",
        surface: "#FFFFFF",
        raised: "#F3F4F6",
        rail: "#FFFFFF",
        ink: "#111827",
        secondary: "#4B5563",
        muted: "#6B7280",
        line: "#E5E7EB",
        brand: "var(--brand, #D97706)",
        "brand-hover": "var(--brand-hover, #B45309)",
        "brand-soft": "var(--brand-soft, #FEF3C7)",
        "brand-border": "var(--brand-border, #FDE68A)",
        "brand-text": "var(--brand-text, #92400E)",
        accent: "var(--brand, #D97706)",
        "accent-hover": "var(--brand-hover, #B45309)",
        "accent-soft": "var(--brand-soft, #FEF3C7)",
        "accent-ink": "var(--brand-text, #92400E)",
        good: "#065F46",
        "good-soft": "#ECFDF5",
        warn: "#92400E",
        "warn-soft": "#FFFBEB",
        action: "#3730A3",
        "action-soft": "#EEF2FF",
        bad: "#9F1239",
        "bad-soft": "#FFF1F2",
      },
      fontFamily: {
        sans: ["IBM Plex Sans", "Segoe UI", "system-ui", "sans-serif"],
        serif: ["Source Serif 4", "Georgia", "Iowan Old Style", "Cambria", "serif"],
        mono: ["IBM Plex Mono", "ui-monospace", "SFMono-Regular", "monospace"],
      },
      boxShadow: {
        raise: "0 1px 2px rgba(17, 24, 39, 0.04)",
      },
      borderRadius: {
        control: "8px",
        card: "12px",
        pill: "999px",
      },
      maxWidth: {
        app: "1440px",
      },
    },
  },
  plugins: [],
};
