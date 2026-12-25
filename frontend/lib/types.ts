/**
 * Shared data types for the dashboard.
 *
 * These mirror the existing `game_stats` table (see AGENTS.md). The table is
 * not modified by this application — types describe reads only.
 */

export const CHART_CATEGORIES = [
  "top-trending",
  "up-and-coming",
  "top-playing-now",
  "top-earning",
] as const;

export const DEFAULT_HISTORY_RANGE = "3d" as const;

/** History granularity options, in the order the user cycles through them. */
export const HISTORY_RANGES = [
  { key: "3h", label: "Every 3 hours", hours: 3 },
  { key: "1d", label: "Daily", hours: 24 },
  { key: "3d", label: "Every 3 days", hours: 72 },
  { key: "1w", label: "Weekly", hours: 168 },
  { key: "1mo", label: "Monthly", hours: 720 },
] as const;

export type HistoryRangeKey = (typeof HISTORY_RANGES)[number]["key"];

export interface HistoryRange {
  key: HistoryRangeKey;
  label: string;
  hours: number;
}

export type ChartCategory = (typeof CHART_CATEGORIES)[number];

export const CATEGORY_LABELS: Record<ChartCategory, string> = {
  "top-trending": "Top Trending",
  "up-and-coming": "Up and Coming",
  "top-playing-now": "Top Playing Now",
  "top-earning": "Top Earning",
};

/** A row of game_stats as read from Supabase. */
export interface GameStatRow {
  universe_id: number;
  chart_category: string;
  game_name: string;
  current_player_count: number;
  total_upvotes: number;
  total_downvotes: number;
  content_maturity: string | null;
  genre_l1: string | null;
  scraped_at: string;
}

/** Optional enrichment stored once per universe, independently of chart category. */
export interface GameEnrichment {
  universe_id: number;
  genre_l1: string | null;
  genre_l2: string | null;
  desktop_enabled: boolean | null;
  mobile_enabled: boolean | null;
  tablet_enabled: boolean | null;
  console_enabled: boolean | null;
}

export type EnrichmentStatus = "available" | "pending" | "unavailable";

/** Latest snapshot row for a game in a category, joined with movement vs the previous snapshot. */
export interface RankedGame {
  universe_id: number;
  game_name: string;
  current_player_count: number;
  total_upvotes: number;
  total_downvotes: number;
  content_maturity: string | null;
  genre_l1: string | null;
  /** Position when rows are ordered by current_player_count desc (derived, not Roblox's official rank). */
  position: number;
  /** Player-count change vs the category's previous snapshot. Null when no earlier snapshot exists. */
  player_delta: number | null;
  /** True when the game is absent from the category's previous snapshot (new on the chart). */
  entered: boolean;
  /** Enrichment is optional and never controls whether the chart row is shown. */
  enrichment: GameEnrichment | null;
  enrichment_status: EnrichmentStatus;
}

/** A game present in a category's previous snapshot but absent from the current one. */
export interface ExitedGame {
  universe_id: number;
  game_name: string;
  genre_l1: string | null;
  /** Its player count in the previous (last) snapshot it appeared in. */
  last_player_count: number;
}

/** One category's current snapshot with its full movement context vs the previous snapshot. */
export interface CategorySnapshot {
  category: ChartCategory;
  games: RankedGame[];
  currentAt: string;
  previousAt: string | null;
  exited: ExitedGame[];
}

/** A snapshot timestamp with its row count, per category. */
export interface SnapshotInfo {
  scraped_at: string;
  row_count: number;
}
