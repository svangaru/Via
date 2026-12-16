import type { Config } from "tailwindcss";

/**
 * Via design tokens (see the redesign style guide): ink, graphite greys,
 * linen and sand neutrals, and one emerald accent.
 */
const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        ink: "#0A0A0A",
        graphite: {
          600: "#373739",
          500: "#5C5D61",
          400: "#8E8F93",
          200: "#BBBDC2",
        },
        line: "#E6E6E3",
        linen: "#F3EFE6",
        sand: "#E3DACA",
        emerald: {
          DEFAULT: "#0E3B2C",
          600: "#1E5A45",
        },
      },
      fontFamily: {
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "monospace"],
      },
      letterSpacing: {
        tightest: "-0.035em",
        tighter: "-0.025em",
        tight: "-0.015em",
        label: "0.06em",
      },
      borderRadius: {
        DEFAULT: "4px",
      },
      transitionTimingFunction: {
        via: "cubic-bezier(.33,1,.68,1)",
      },
    },
  },
  plugins: [],
};
export default config;
