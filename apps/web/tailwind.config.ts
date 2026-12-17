import type { Config } from "tailwindcss";

/**
 * Via design tokens (see the redesign style guide): ink, graphite greys,
 * linen and sand neutrals, and one emerald accent.
 */
const config: Config = {
  darkMode: "class",
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      // Every colour is a CSS variable (see globals.css), so the `dark` class
      // on <html> swaps the whole palette. `white` is the page surface.
      colors: {
        white: "rgb(var(--c-paper) / <alpha-value>)",
        ink: "rgb(var(--c-ink) / <alpha-value>)",
        graphite: {
          600: "rgb(var(--c-g600) / <alpha-value>)",
          500: "rgb(var(--c-g500) / <alpha-value>)",
          400: "rgb(var(--c-g400) / <alpha-value>)",
          200: "rgb(var(--c-g200) / <alpha-value>)",
        },
        line: "rgb(var(--c-line) / <alpha-value>)",
        linen: "rgb(var(--c-linen) / <alpha-value>)",
        sand: "rgb(var(--c-sand) / <alpha-value>)",
        emerald: {
          DEFAULT: "rgb(var(--c-emerald) / <alpha-value>)",
          600: "rgb(var(--c-emerald-600) / <alpha-value>)",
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
