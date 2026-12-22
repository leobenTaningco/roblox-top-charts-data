import type { Config } from "tailwindcss";
import { tokens } from "./lib/tokens";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ground: tokens.colors.ground,
        paper: tokens.colors.paper,
        "paper-deep": tokens.colors.paperDeep,
        ink: tokens.colors.ink,
        "ink-soft": tokens.colors.inkSoft,
        "ink-faint": tokens.colors.inkFaint,
        rule: tokens.colors.rule,
        "rule-strong": tokens.colors.ruleStrong,
        accent: tokens.colors.accent,
        gain: tokens.colors.gain,
        loss: tokens.colors.loss,
      },
      fontFamily: {
        sans: [...tokens.fonts.sans],
        mono: [...tokens.fonts.mono],
      },
      fontSize: {
        // Agate-adjacent data sizes for dense chart tables.
        data: ["13px", "18px"],
        "data-lg": ["16px", "22px"], // Increased from 15px/20px to meet legible-functional-text floor (11px+) and improve scanning
      },
      borderWidth: {
        hairline: "1px",
      },
    },
  },
  plugins: [],
};

export default config;
