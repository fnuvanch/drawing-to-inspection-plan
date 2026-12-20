/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        canvas: "#f3f5f7",
        surface: "#ffffff",
        raised: "#e8edf1",
        rail: "#e7eef2",
        ink: "#15202b",
        secondary: "#3d4c5c",
        muted: "#5c6b7a",
        line: "rgba(21, 32, 43, 0.10)",
        accent: "#1a5270",
        "accent-hover": "#143e56",
        "accent-soft": "#e4eef3",
        stamp: "#9a4a1a",
        "stamp-soft": "#f6ebe3",
        good: "#1b7a45",
        "good-soft": "#e5f4eb",
        warn: "#9a6700",
        "warn-soft": "#f8efd6",
        bad: "#b42318",
        "bad-soft": "#f8e6e4",
      },
      fontFamily: {
        sans: ["IBM Plex Sans", "Segoe UI", "sans-serif"],
        mono: ["IBM Plex Mono", "ui-monospace", "monospace"],
      },
      boxShadow: {
        raise: "0 1px 2px rgba(21, 32, 43, 0.05)",
      },
      borderRadius: {
        control: "8px",
        card: "12px",
      },
      maxWidth: {
        app: "1520px",
      },
    },
  },
  plugins: [],
};
