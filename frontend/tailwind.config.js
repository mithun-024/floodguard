/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        darkBg: "#0B0D0F",
        panel: "#121619",
        secondary: "#181D21",
        borders: "#252D32",
        teal: {
          DEFAULT: "#00E5BE",
          glow: "rgba(0, 229, 190, 0.2)",
          dark: "#00856E",
        },
        cyan: {
          DEFAULT: "#00B8D9",
          glow: "rgba(0, 184, 217, 0.2)",
        },
        risk: {
          safe: "#9CEB70",
          low: "#9CEB70",
          moderate: "#FFD166",
          high: "#FF9F43",
          critical: "#FF5B65",
        },
        textMain: "#F4F7F8",
        textMuted: "#8B979F",
        "text-main": "#F4F7F8",
        "text-muted": "#8B979F",
        // legacy palette fallback
        forest: "#121619",
        charcoal: "#0B0D0F",
        ivory: "#F4F7F8",
        sage: "#00E5BE",
        terracotta: "#FF5B65",
        stone: "#8B979F",
        sev: { low: "#9CEB70", moderate: "#FFD166", high: "#FF9F43", critical: "#FF5B65" },
      },
      fontFamily: {
        sans: ['"Inter"', '"IBM Plex Sans"', "system-ui", "sans-serif"],
        mono: ['"JetBrains Mono"', '"IBM Plex Mono"', "ui-monospace", "monospace"],
      },
      boxShadow: {
        glowTeal: "0 0 16px rgba(0, 229, 190, 0.25)",
        glowCyan: "0 0 16px rgba(0, 184, 217, 0.25)",
        glowRed: "0 0 16px rgba(255, 91, 101, 0.25)",
        panel: "0 4px 20px rgba(0, 0, 0, 0.45)",
      },
    },
  },
  plugins: [],
};
