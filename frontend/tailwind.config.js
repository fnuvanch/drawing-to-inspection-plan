/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        canvas: "#f4f1ec",
        surface: "#ffffff",
        raised: "#f7f4ef",
        rail: "#fbfaf7",
        ink: "#1c1917",
        secondary: "#44403c",
        muted: "#78716c",
        line: "rgba(28, 25, 23, 0.10)",
        accent: "var(--accent)",
        "accent-hover": "var(--accent-hover)",
        "accent-soft": "var(--accent-soft)",
        "accent-ink": "var(--accent-ink)",
        stamp: "#c45c26",
        "stamp-soft": "#f8ede4",
        good: "#166534",
        "good-soft": "#dcfce7",
        warn: "#92400e",
        "warn-soft": "#fef3c7",
        action: "#3730a3",
        "action-soft": "#e0e7ff",
        bad: "#b42318",
        "bad-soft": "#fee4e2",
      },
      fontFamily: {
        sans: ["IBM Plex Sans", "Segoe UI", "sans-serif"],
        serif: ["Source Serif 4", "Georgia", "serif"],
        mono: ["IBM Plex Mono", "ui-monospace", "monospace"],
      },
      boxShadow: {
        raise: "0 1px 2px rgba(28, 25, 23, 0.05)",
      },
      borderRadius: {
        control: "10px",
        card: "14px",
        pill: "999px",
      },
      maxWidth: {
        app: "1680px",
      },
    },
  },
  plugins: [],
};
