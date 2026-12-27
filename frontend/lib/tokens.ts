/**
 * Instrument Panel design tokens.
 *
 * Single source of truth for the visual direction: a dark, low-glare research
 * console — near-black ground, lifted panels, hairline rules, mono numerals,
 * color reserved for meaning (movement, category identity). All Tailwind theme
 * extensions reference this intent; components consume tokens, not literals,
 * so the direction stays swappable.
 */

export const tokens = {
  colors: {
    // Ground and surfaces — near-black instrument ground, lifted panel surface,
    // one more step up for hover/raised chips.
    ground: "#0b0d0e",
    paper: "#121517",
    paperDeep: "#181c1e",
    // Ink — off-white text steps for dark surfaces.
    ink: "#e8e9e5",
    inkSoft: "#a6aaa4",
    inkFaint: "#878b84",
    // Chart rules — hairlines and separators.
    rule: "#23282a",
    ruleStrong: "#33383b",
    // Accent — instrument amber: wordmark accent, link hover, focus, selection.
    accent: "#e3b25c",
    accentDeep: "#c8933f",
    // Positive movement — signal green, only ever meaning "gained".
    gain: "#4cc38a",
    // Loss movement — warm red, distinct from gain for color-blind safety.
    loss: "#ef7a6d",
    // Category hues — one per chart category, lightened for dark ground,
    // used for identity in charts and panel slugs.
    "cat-trending": "#ff8d7d",
    "cat-upcoming": "#45c9a0",
    "cat-playing": "#6fa8ff",
    "cat-earning": "#d9a441",
  },
  fonts: {
    sans: ["var(--font-sans)"],
    mono: ["var(--font-mono)"],
  },
} as const;

export const CATEGORY_HUES: Record<string, string> = {
  "top-trending": tokens.colors["cat-trending"],
  "up-and-coming": tokens.colors["cat-upcoming"],
  "top-playing-now": tokens.colors["cat-playing"],
  "top-earning": tokens.colors["cat-earning"],
};

// Genre trend series colors — validated dark-surface categorical palette
// (slots 1-6, adjacent-pair CVD-safe; verified with scripts/validate_palette.js).
// Assigned by genre identity (alphabetical), never by rank, so a genre keeps its
// color across range changes. Surfaces: paper #121517 / paperDeep #181c1e.
export const GENRE_HUES: readonly string[] = [
  "#338ced", // blue
  "#e76624", // orange
  "#00a888", // aqua
  "#d28e05", // yellow
  "#e24d8b", // magenta
  "#0aac23", // green
] as const;

/** Deterministic genre identity color, independent of visible/ranked genre set. */
export function genreColor(genre: string): string {
  let hash = 2166136261;
  for (let index = 0; index < genre.length; index += 1) {
    hash ^= genre.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return GENRE_HUES[(hash >>> 0) % GENRE_HUES.length];
}
