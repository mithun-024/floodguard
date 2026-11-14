/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        forest: "#193D2D", charcoal: "#202722", ivory: "#F5F2E9", sage: "#A8B59B", terracotta: "#C85C45", stone: "#85857B",
        sev: { low: "#7C9A6B", moderate: "#D2A53C", high: "#C85C45", critical: "#8E2A2A" },
      },
      fontFamily: {
        serif: ['"Newsreader"', "Georgia", "serif"],
        sans: ['"IBM Plex Sans"', "system-ui", "sans-serif"],
        mono: ['"IBM Plex Mono"', "ui-monospace", "monospace"],
      },
    },
  },
  plugins: [],
};
