import { supabase } from "./supabase";
import {
  normalizeGameSearchQuery,
  rankGameSearchResults,
  type GameSearchResult,
} from "./game-search";
import {
  CHART_CATEGORIES,
  DEFAULT_HISTORY_RANGE,
  HISTORY_RANGES,
  type HistoryRangeKey,
} from "./types";
import type {
  CategorySnapshot,
  ChartCategory,
  EnrichmentStatus,
  ExitedGame,
  GameEnrichment,
  GameStatRow,
  RankedGame,
  SnapshotInfo,
} from "./types";

/**
 * Data access for the dashboard. PostgreSQL does filtering and aggregation;
 * these helpers shape reads for the UI. Deltas are always computed against
 * the latest snapshot *of the same category* strictly earlier than the
 * current one — categories are never assumed to share timestamps.
 */

/** The latest snapshot per category; `row_count` counts that category's rows only. */
export async function getLatestSnapshots(): Promise<Record<string, SnapshotInfo>> {
  // Large enough to cover every category's latest snapshot even if snapshots
  // grow past ~100 rows each; rows arrive newest-first.
  const { data, error } = await supabase
    .from("game_stats")
    .select("chart_category, scraped_at")
    .order("scraped_at", { ascending: false })
    .limit(1000);

  if (error) throw error;

  // First occurrence of a category is its latest snapshot. Rows sharing that
  // timestamp count toward it; rows from the same category at older
  // timestamps never do — categories that share a timestamp must not
  // inflate each other's row counts.
  const latest = new Map<string, SnapshotInfo>();
  for (const row of data as { chart_category: string; scraped_at: string }[]) {
    const current = latest.get(row.chart_category);
    if (!current) {
      latest.set(row.chart_category, { scraped_at: row.scraped_at, row_count: 1 });
    } else if (current.scraped_at === row.scraped_at) {
      current.row_count += 1;
    }
  }
  return Object.fromEntries(latest);
}

/** Search only the latest snapshot in each chart category, not repeated history rows. */
export async function searchGames(query: string, limit = 8): Promise<GameSearchResult[]> {
  const normalizedQuery = normalizeGameSearchQuery(query);
  if (normalizedQuery.length < 2 || limit <= 0) return [];

  const pattern = `%${normalizedQuery.replace(/[\\%_]/g, "\\$&")}%`;
  const snapshots = await Promise.all(
    CHART_CATEGORIES.map(async (category) => {
      const { data, error, count } = await supabase
        .from("game_stats")
        .select("scraped_at")
        .eq("chart_category", category)
        .order("scraped_at", { ascending: false })
        .limit(1);

      if (error) throw error;
      return {
        category,
        scrapedAt: (data?.[0] as { scraped_at: string } | undefined)?.scraped_at,
      };
    }),
  );
  const categoryResults = await Promise.all(
    snapshots
      .filter(
        (snapshot): snapshot is { category: (typeof CHART_CATEGORIES)[number]; scrapedAt: string } =>
          Boolean(snapshot.scrapedAt),
      )
      .map(async ({ category, scrapedAt }) => {
        const { data, error } = await supabase
          .from("game_stats")
          .select("universe_id, game_name, current_player_count, scraped_at")
          .eq("chart_category", category)
          .eq("scraped_at", scrapedAt)
          .ilike("game_name", pattern)
          .order("current_player_count", { ascending: false })
          .limit(20);

        if (error) throw error;
        return (data ?? []) as GameSearchResult[];
      }),
  );

  return rankGameSearchResults(categoryResults.flat(), normalizedQuery, Math.min(limit, 20));
}

/** Snapshot timestamps for one category within a window (for range options and stamps). */
export async function getSnapshotTimes(category: ChartCategory): Promise<string[]> {
  const { data, error } = await supabase
    .from("game_stats")
    .select("scraped_at")
    .eq("chart_category", category)
    .order("scraped_at", { ascending: false })
    .limit(2000);

  if (error) throw error;
  return [...new Set((data as { scraped_at: string }[]).map((r) => r.scraped_at))];
}

/**
 * One category's current snapshot with movement vs its previous snapshot:
 * player-count deltas, entered games (no previous row), and exited games
 * (present before, absent now). Deltas are computed in the browser from two
 * batched reads (current + previous snapshot rows of the same category);
 * positional ordering derives from current_player_count, never Roblox's
 * official rank. Panels, movers, and entered/exited chips all derive from
 * this single read set.
 */
export async function getCategorySnapshot(category: ChartCategory): Promise<CategorySnapshot> {
  // Two most recent distinct snapshot timestamps for this category.
  const { data: times, error: timesError } = await supabase
    .from("game_stats")
    .select("scraped_at")
    .eq("chart_category", category)
    .order("scraped_at", { ascending: false })
    .limit(200);

  if (timesError) throw timesError;
  const distinctTimes = [...new Set((times as { scraped_at: string }[]).map((r) => r.scraped_at))];
  if (distinctTimes.length === 0) {
    return { category, games: [], currentAt: "", previousAt: null, exited: [] };
  }

  const current = await fetchSnapshotRows(category, distinctTimes[0]);
  const enrichment = await fetchGameEnrichment(current.map((row) => row.universe_id));
  const ranked: RankedGame[] = current
    .map((row) => {
      const gameEnrichment = enrichment.byUniverseId.get(row.universe_id) ?? null;
      const enrichmentStatus: EnrichmentStatus = enrichment.unavailable
        ? "unavailable"
        : gameEnrichment
        ? "available"
        : "pending";
      return {
        ...row,
        position: 0,
        player_delta: null,
        entered: false,
        enrichment: gameEnrichment,
        enrichment_status: enrichmentStatus,
      };
    })
    .sort((a, b) => b.current_player_count - a.current_player_count);
  ranked.forEach((row, i) => (row.position = i + 1));

  const exited: ExitedGame[] = [];
  const previousAt = distinctTimes[1] ?? null;
  if (previousAt) {
    const prev = await fetchSnapshotRows(category, previousAt);
    const prevByUniverse = new Map(prev.map((r) => [r.universe_id, r]));
    for (const row of ranked) {
      const before = prevByUniverse.get(row.universe_id);
      if (before) {
        row.player_delta = row.current_player_count - before.current_player_count;
      } else {
        row.entered = true;
      }
    }
    for (const before of prev) {
      if (!current.some((r) => r.universe_id === before.universe_id)) {
        exited.push({
          universe_id: before.universe_id,
          game_name: before.game_name,
          genre_l1: before.genre_l1,
          last_player_count: before.current_player_count,
        });
      }
    }
  }
  return { category, games: ranked, currentAt: distinctTimes[0], previousAt, exited };
}

async function fetchGameEnrichment(universeIds: number[]): Promise<{
  byUniverseId: Map<number, GameEnrichment>;
  unavailable: boolean;
}> {
  const uniqueIds = [...new Set(universeIds)];
  if (uniqueIds.length === 0) {
    return { byUniverseId: new Map(), unavailable: false };
  }

  const { data, error } = await supabase
    .from("game_enrichment")
    .select(
      "universe_id, genre_l1, genre_l2, desktop_enabled, mobile_enabled, tablet_enabled, console_enabled",
    )
    .in("universe_id", uniqueIds);

  if (error) {
    console.error("Could not load game enrichment; chart stats remain available.", error);
    return { byUniverseId: new Map(), unavailable: true };
  }

  const byUniverseId = new Map<number, GameEnrichment>();
  for (const row of (data ?? []) as GameEnrichment[]) {
    byUniverseId.set(row.universe_id, row);
  }
  return { byUniverseId, unavailable: false };
}

/** Enrichment for one game (game detail page); null when the game is not enriched. */
export async function fetchGameEnrichmentById(universeId: number): Promise<GameEnrichment | null> {
  const { data, error } = await supabase
    .from("game_enrichment")
    .select(
      "universe_id, genre_l1, genre_l2, desktop_enabled, mobile_enabled, tablet_enabled, console_enabled",
    )
    .eq("universe_id", universeId)
    .maybeSingle();

  if (error) throw error;
  return (data as GameEnrichment | null) ?? null;
}

async function fetchSnapshotRows(category: string, scrapedAt: string): Promise<GameStatRow[]> {
  const { data, error } = await supabase
    .from("game_stats")
    .select(
      "universe_id, chart_category, game_name, current_player_count, total_upvotes, total_downvotes, content_maturity, genre_l1, scraped_at",
    )
    .eq("chart_category", category)
    .eq("scraped_at", scrapedAt);

  if (error) throw error;
  return data as GameStatRow[];
}

/**
 * Query game_stats rows for one game across every category within a UTC window,
 * paginated by timestamp so a dense multi-category history never risks a response
 * limit. Rows keep their chart_category, so the UI can see each entry.
 */
export async function fetchGameStatsPage(
  universeId: number,
  fromUtc: string,
  toUtc: string,
  page: number,
  pageSize: number,
): Promise<{ data: GameStatRow[] | null; error: string | null }> {
  const { data, error } = await supabase
    .from("game_stats")
    .select(
      "universe_id, chart_category, game_name, current_player_count, total_upvotes, total_downvotes, content_maturity, genre_l1, scraped_at",
    )
    .eq("universe_id", universeId)
    .gte("scraped_at", fromUtc)
    .lt("scraped_at", toUtc)
    .order("scraped_at", { ascending: true })
    .range(page * pageSize, page * pageSize + pageSize - 1);

  if (error) return { data: null, error: error.message };
  return { data: (data ?? []) as GameStatRow[], error: null };
}

/**
 * Resolve the UTC window for a history cadence. The window ends "now" and runs
 * back one cadence, so it always covers the freshest snapshots — a snapped,
 * epoch-aligned end could lag the latest data by a whole cadence on "3d" or wider.
 */
export function resolveHistoryRange(range: HistoryRangeKey | string): { fromUtc: string; toUtc: string } {
  // Unknown keys fall back to the default range's span so callers passing an
  // unvalidated param get the same window as DEFAULT_HISTORY_RANGE.
  const hours =
    HISTORY_RANGES.find((r) => r.key === range)?.hours ??
    HISTORY_RANGES.find((r) => r.key === DEFAULT_HISTORY_RANGE)!.hours;
  const end = Date.now();
  return {
    fromUtc: new Date(end - hours * 3_600_000).toISOString(),
    toUtc: new Date(end).toISOString(),
  };
}

export interface GenreStat {
  genre_l1: string;
  total_players: number;
  game_count: number;
  avg_like_ratio: number | null;
  total_upvotes: number;
  total_downvotes: number;
}

export type GenreOpportunityGrowthStatus =
  | "available"
  | "no-baseline"
  | "no-interval"
  | "small-sample"
  | "zero-market-baseline"
  | "zero-genre-baseline";

export interface GenreOpportunity {
  genre: string;
  game_count: number;
  total_players: number;
  median_players: number;
  paired_game_count: number;
  /** Genre growth minus tracked-market growth, in percentage points. */
  relative_growth_pp: number | null;
  growth_status: GenreOpportunityGrowthStatus;
}

export interface GenreOpportunityMatrix {
  current_by_category: Record<ChartCategory, string | null>;
  baseline_by_category: Record<ChartCategory, string | null>;
  genres: GenreOpportunity[];
}

type GenreOpportunityRow = Pick<
  GameStatRow,
  "universe_id" | "chart_category" | "genre_l1" | "current_player_count" | "scraped_at"
>;

const MIN_PAIRED_GAMES_FOR_GROWTH = 5;
const CATEGORY_PRIORITY = new Map(CHART_CATEGORIES.map((category, index) => [category, index]));

/**
 * Compare the latest shared category snapshots at the ends of a history window.
 * All demand dimensions use the current snapshot; growth uses only games present
 * in both snapshots, grouped by their current-snapshot genre.
 */
export async function getGenreOpportunityMatrix(
  fromUtc: string,
  toUtc: string,
): Promise<GenreOpportunityMatrix> {
  const [currentByCategory, baselineByCategory] = await Promise.all([
    latestCategorySnapshotsAtOrBefore(toUtc),
    latestCategorySnapshotsAtOrBefore(fromUtc),
  ]);
  const [currentRows, baselineRows] = await Promise.all([
    fetchOpportunitySnapshotRows(currentByCategory),
    fetchOpportunitySnapshotRows(baselineByCategory),
  ]);

  const hasBaselineSnapshot = CHART_CATEGORIES.some((category) => baselineByCategory[category] !== null);
  return aggregateGenreOpportunityMatrix(
    currentRows,
    hasBaselineSnapshot ? baselineRows : null,
    currentByCategory,
    baselineByCategory,
  );
}

/** Aggregate category-local snapshot pairs using one canonical row per universe ID. */
export function aggregateGenreOpportunityMatrix(
  currentRows: GenreOpportunityRow[],
  baselineRows: GenreOpportunityRow[] | null,
  currentByCategory: Record<ChartCategory, string | null>,
  baselineByCategory: Record<ChartCategory, string | null>,
): GenreOpportunityMatrix {
  const currentGames = deduplicateOpportunityGames(currentRows);
  const baselineGames = baselineRows ? deduplicateOpportunityGames(baselineRows) : null;
  const pairedGames = new Map<number, { current: GenreOpportunityRow; baseline: GenreOpportunityRow }>();

  if (baselineGames) {
    for (const [universeId, current] of currentGames) {
      const baseline = baselineGames.get(universeId);
      if (baseline) pairedGames.set(universeId, { current, baseline });
    }
  }

  const marketBaseline = [...pairedGames.values()].reduce(
    (sum, game) => sum + game.baseline.current_player_count,
    0,
  );
  const marketCurrent = [...pairedGames.values()].reduce(
    (sum, game) => sum + game.current.current_player_count,
    0,
  );
  const hasInterval = CHART_CATEGORIES.some((category) => {
    const currentAt = currentByCategory[category];
    const baselineAt = baselineByCategory[category];
    return currentAt !== null && baselineAt !== null && Date.parse(currentAt) > Date.parse(baselineAt);
  });
  const hasBaselineSnapshot = CHART_CATEGORIES.some((category) => baselineByCategory[category] !== null);
  const marketGrowth =
    hasInterval && marketBaseline > 0
      ? ((marketCurrent - marketBaseline) / marketBaseline) * 100
      : null;

  const currentByGenre = new Map<string, GenreOpportunityRow[]>();
  for (const game of currentGames.values()) {
    const genre = normalizeOpportunityGenre(game.genre_l1);
    const games = currentByGenre.get(genre) ?? [];
    games.push(game);
    currentByGenre.set(genre, games);
  }

  const pairedByGenre = new Map<
    string,
    Array<{ current: GenreOpportunityRow; baseline: GenreOpportunityRow }>
  >();
  for (const game of pairedGames.values()) {
    const genre = normalizeOpportunityGenre(game.current.genre_l1);
    const games = pairedByGenre.get(genre) ?? [];
    games.push(game);
    pairedByGenre.set(genre, games);
  }

  const genres = [...currentByGenre.entries()].map(([genre, games]): GenreOpportunity => {
    const players = games.map((game) => game.current_player_count);
    const paired = pairedByGenre.get(genre) ?? [];
    const genreBaseline = paired.reduce((sum, game) => sum + game.baseline.current_player_count, 0);
    const genreCurrent = paired.reduce((sum, game) => sum + game.current.current_player_count, 0);

    let growthStatus: GenreOpportunityGrowthStatus = "available";
    let relativeGrowth: number | null = null;
    if (!baselineRows || !hasBaselineSnapshot) {
      growthStatus = "no-baseline";
    } else if (!hasInterval) {
      growthStatus = "no-interval";
    } else if (paired.length < MIN_PAIRED_GAMES_FOR_GROWTH) {
      growthStatus = "small-sample";
    } else if (marketBaseline === 0 || marketGrowth === null) {
      growthStatus = "zero-market-baseline";
    } else if (genreBaseline === 0) {
      growthStatus = "zero-genre-baseline";
    } else {
      const genreGrowth = ((genreCurrent - genreBaseline) / genreBaseline) * 100;
      relativeGrowth = genreGrowth - marketGrowth;
    }

    return {
      genre,
      game_count: games.length,
      total_players: players.reduce((sum, count) => sum + count, 0),
      median_players: median(players),
      paired_game_count: paired.length,
      relative_growth_pp: relativeGrowth,
      growth_status: growthStatus,
    };
  });

  genres.sort((a, b) => b.total_players - a.total_players || a.genre.localeCompare(b.genre));
  return { current_by_category: currentByCategory, baseline_by_category: baselineByCategory, genres };
}

function deduplicateOpportunityGames(rows: GenreOpportunityRow[]): Map<number, GenreOpportunityRow> {
  const games = new Map<number, GenreOpportunityRow>();
  for (const row of rows) {
    const existing = games.get(row.universe_id);
    if (!existing || compareOpportunityRows(row, existing) < 0) {
      games.set(row.universe_id, row);
    }
  }
  return games;
}

function compareOpportunityRows(a: GenreOpportunityRow, b: GenreOpportunityRow): number {
  if (a.current_player_count !== b.current_player_count) {
    return b.current_player_count - a.current_player_count;
  }
  const priorityA = CATEGORY_PRIORITY.get(a.chart_category as (typeof CHART_CATEGORIES)[number]) ?? Infinity;
  const priorityB = CATEGORY_PRIORITY.get(b.chart_category as (typeof CHART_CATEGORIES)[number]) ?? Infinity;
  return priorityA - priorityB || a.chart_category.localeCompare(b.chart_category);
}

function normalizeOpportunityGenre(genre: string | null): string {
  return genre?.trim() || "Uncategorized";
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[middle - 1] + sorted[middle]) / 2
    : sorted[middle];
}

async function latestCategorySnapshotsAtOrBefore(
  cutoff: string,
): Promise<Record<ChartCategory, string | null>> {
  const entries = await Promise.all(
    CHART_CATEGORIES.map(async (category) => [
      category,
      await latestCategorySnapshotAtOrBefore(category, cutoff),
    ] as const),
  );
  return Object.fromEntries(entries) as Record<ChartCategory, string | null>;
}

async function latestCategorySnapshotAtOrBefore(category: string, cutoff: string): Promise<string | null> {
  const { data, error } = await supabase
    .from("game_stats")
    .select("scraped_at")
    .eq("chart_category", category)
    .lte("scraped_at", cutoff)
    .order("scraped_at", { ascending: false })
    .limit(1);
  if (error) throw error;
  return (data as { scraped_at: string }[] | null)?.[0]?.scraped_at ?? null;
}

async function fetchOpportunitySnapshotRows(
  snapshots: Record<ChartCategory, string | null>,
): Promise<GameStatRow[]> {
  const categoryRows = await Promise.all(
    CHART_CATEGORIES.map(async (category) => {
      const scrapedAt = snapshots[category];
      if (!scrapedAt) return [];

      const rows: GameStatRow[] = [];
      let page = 0;
      while (true) {
        const { data, error } = await supabase
          .from("game_stats")
          .select(
            "universe_id, chart_category, game_name, current_player_count, total_upvotes, total_downvotes, content_maturity, genre_l1, scraped_at",
          )
          .eq("chart_category", category)
          .eq("scraped_at", scrapedAt)
          .order("universe_id", { ascending: true })
          .range(page * 5000, page * 5000 + 4999);
        if (error) throw error;
        const batch = (data ?? []) as GameStatRow[];
        rows.push(...batch);
        if (batch.length < 5000) break;
        page += 1;
      }
      return rows;
    }),
  );
  return categoryRows.flat();
}

/** One point in a genre trend chart: a scrape pass with total players and game count for a genre. */
export interface GenreTrendPoint {
  scraped_at: string;
  genre_l1: string;
  total_players: number;
  game_count: number;
}

/** One genre's tracked-sample HHI at an exact scrape pass. */
export interface GenreConcentrationPoint {
  scraped_at: string;
  genre_l1: string;
  hhi: number | null;
  total_players: number;
  game_count: number;
}

export interface GenreCombinationTrendPoint {
  scraped_at: string;
  genre_l1: string;
  genre_l2: string;
  total_players: number;
  game_count: number;
}

export interface GenreRankingEntry {
  key: string;
  genre_l1: string;
  genre_l2: string | null;
  total_players: number;
  game_count: number;
  rank: number;
}

export interface GenreRankingComparison {
  currentAt: string;
  previousAt: string | null;
  /**
   * Baseline timestamp each category actually contributed, keyed by chart
   * category. Categories rarely scrape in lockstep, so each one is compared
   * against its own latest snapshot at/before the 7-day cutoff; `previousAt`
   * is only the newest of these. UI displaying a single "compared with" stamp
   * should surface this map when the values differ.
   */
  previousByCategory: Record<string, string | null>;
  genres: { current: GenreRankingEntry[]; previous: GenreRankingEntry[] };
  combinations: { current: GenreRankingEntry[]; previous: GenreRankingEntry[] };
}

/** Aggregate total players and like ratio per genre_l1 from the latest category snapshots. */
export async function getGenreAggregations(): Promise<GenreStat[]> {
  // Get latest snapshots for all categories. Each category is fetched
  // independently (Promise.allSettled): one failing category must not wipe
  // out the other genres — a partial archive is worse than a wrong one.
  const latestMap = await getLatestSnapshots();
  const snapshots = await Promise.allSettled(
    Object.entries(latestMap).map(([category, info]) => fetchSnapshotRows(category, info.scraped_at)),
  );

  const allRows: GameStatRow[] = [];
  snapshots.forEach((result) => {
    if (result.status === "fulfilled") allRows.push(...result.value);
    else console.error("Could not load one category's latest snapshot; excluding it.", result.reason);
  });

  // Deduplicate by universe_id (a game might appear in multiple categories)
  const uniqueGames = new Map<number, GameStatRow>();
  for (const r of allRows) {
    if (!uniqueGames.has(r.universe_id)) {
      uniqueGames.set(r.universe_id, r);
    }
  }

  const genreMap = new Map<string, { players: number; count: number; up: number; down: number }>();
  for (const g of uniqueGames.values()) {
    const genre = g.genre_l1 || "Uncategorized";
    const cur = genreMap.get(genre) || { players: 0, count: 0, up: 0, down: 0 };
    cur.players += g.current_player_count;
    cur.count += 1;
    cur.up += g.total_upvotes || 0;
    cur.down += g.total_downvotes || 0;
    genreMap.set(genre, cur);
  }

  const results: GenreStat[] = [];
  for (const [genre_l1, stats] of genreMap.entries()) {
    const totalVotes = stats.up + stats.down;
    const avg_like_ratio = totalVotes > 0 ? Math.round((stats.up / totalVotes) * 100) : null;
    results.push({
      genre_l1,
      total_players: stats.players,
      game_count: stats.count,
      avg_like_ratio,
      total_upvotes: stats.up,
      total_downvotes: stats.down,
    });
  }

  return results.sort((a, b) => b.total_players - a.total_players);
}

/** All snapshots of one game across every category (for the game detail page). */
export async function getGameHistory(
  universeId: number,
): Promise<{ rows: GameStatRow[]; names: Set<string> }> {
  const { data, error } = await supabase
    .from("game_stats")
    .select(
      "universe_id, chart_category, game_name, current_player_count, total_upvotes, total_downvotes, content_maturity, genre_l1, scraped_at",
    )
    .eq("universe_id", universeId)
    .order("scraped_at", { ascending: true });

  if (error) throw error;
  const rows = data as GameStatRow[];
  return { rows, names: new Set(rows.map((r) => r.game_name)) };
}

/**
 * Collapse only truly duplicate history observations: same universe_id, exact
 * scraped_at instant, and identical current_player_count. The scraper writes a
 * game once per chart category, so a game listed in several categories has one
 * row per category per pass; those rows normally repeat identical counts, and
 * only those repeats must not stack into extra chart points or inflate
 * averages.
 *
 * Everything else is preserved: rows at different timestamps within the same
 * minute are distinct asynchronous observations (categories scrape in
 * sequence), and same-instant rows with conflicting counts are contradictory
 * evidence — dropping either value would overstate or understate the series,
 * so both stay.
 */
export function dedupeHistoryRows(rows: GameStatRow[]): GameStatRow[] {
  const seen = new Set<string>();
  const result: GameStatRow[] = [];
  for (const row of rows) {
    const key = `${row.universe_id}\u0000${row.scraped_at}\u0000${row.current_player_count}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(row);
  }
  return result;
}

/** Genre popularity over time: total players per genre_l1 at each scrape pass
 * within a UTC window. A game listed in several chart categories counts once
 * per pass (categories repeat the same counts; summing them would inflate the
 * totals ~4x). Passes where a category is missing still aggregate — a partial
 * pass is real data, and one series must not silence the others.
 *
 * When `category` is given, rows are scoped to that chart category and the
 * per-pass dedup becomes a no-op (one row per game per pass already).
 *
 * Reads every row in the window via pagination (the monthly window is ~30k
 * rows, past a single response's limit) and aggregates in TypeScript.
 */
export async function getGenreTrend(
  fromUtc: string,
  toUtc: string,
  pageSize = 5000,
  category?: ChartCategory,
): Promise<GenreTrendPoint[]> {
  const points: GenreTrendPoint[] = [];
  const seenGames = new Set<string>();
  let page = 0;
  let offset = 0;
  let totalCount: number | null = null;

  while (true) {
    // Optional category scope: a chart page's timeline covers that chart's
    // games only. The tie-breakers keep pagination stable within each pass.
    let request = supabase
      .from("game_stats")
      .select("universe_id, chart_category, genre_l1, current_player_count, scraped_at", {
        count: page === 0 ? "exact" : undefined,
      })
      .gte("scraped_at", fromUtc)
      .lt("scraped_at", toUtc);
    if (category) request = request.eq("chart_category", category);
    const { data, error, count } = await request
      .order("scraped_at", { ascending: true })
      .order("universe_id", { ascending: true })
      .order("chart_category", { ascending: true })
      .range(offset, offset + pageSize - 1);

    if (error) throw error;
    if (page === 0) totalCount = count ?? null;
    const rows = (data ?? []) as Pick<
      GameStatRow,
      "universe_id" | "genre_l1" | "current_player_count" | "scraped_at"
    >[];
    if (rows.length === 0) break;
    points.push(...aggregateGenrePasses(rows, seenGames));
    offset += rows.length;
    if (totalCount !== null && offset >= totalCount) break;
    page += 1;
  }

  // A pass can straddle two pages, so merge per-(pass, genre) accumulations.
  const merged = new Map<string, GenreTrendPoint>();
  for (const p of points) {
    const key = JSON.stringify([Date.parse(p.scraped_at), p.genre_l1]);
    const prev = merged.get(key);
    if (prev) {
      prev.total_players += p.total_players;
      prev.game_count += p.game_count;
    } else {
      merged.set(key, { ...p });
    }
  }
  return [...merged.values()].sort(
    (a, b) =>
      Date.parse(a.scraped_at) - Date.parse(b.scraped_at) ||
      a.genre_l1.localeCompare(b.genre_l1),
  );
}

/**
 * Tracked-sample market concentration by genre and scrape pass. Games repeated
 * across chart categories count once per exact timestamp. HHI uses the standard
 * 0–10,000 scale; a genre with no tracked players has no defined HHI.
 */
export async function getGenreConcentrationTrend(
  fromUtc: string,
  toUtc: string,
  pageSize = 5000,
): Promise<GenreConcentrationPoint[]> {
  type TrendRow = Pick<
    GameStatRow,
    "universe_id" | "chart_category" | "genre_l1" | "current_player_count" | "scraped_at"
  >;
  const allRows: TrendRow[] = [];
  let page = 0;
  let offset = 0;
  let totalCount: number | null = null;

  while (true) {
    const { data, error, count } = await supabase
      .from("game_stats")
      .select("universe_id, chart_category, genre_l1, current_player_count, scraped_at", {
        count: page === 0 ? "exact" : undefined,
      })
      .gte("scraped_at", fromUtc)
      .lt("scraped_at", toUtc)
      .order("scraped_at", { ascending: true })
      .order("chart_category", { ascending: true })
      .order("universe_id", { ascending: true })
      .range(offset, offset + pageSize - 1);

    if (error) throw error;
    if (page === 0) totalCount = count ?? null;
    const rows = (data ?? []) as TrendRow[];
    if (rows.length === 0) break;
    allRows.push(...rows);
    offset += rows.length;
    if (totalCount !== null && offset >= totalCount) break;
    page += 1;
  }

  const seenGames = new Set<string>();
  const grouped = new Map<
    string,
    {
      scraped_at: string;
      genre_l1: string;
      total_players: number;
      squared_players: number;
      game_count: number;
    }
  >();

  for (const row of allRows) {
    const timestamp = Date.parse(row.scraped_at);
    const gameKey = `${timestamp}\u0000${row.universe_id}`;
    if (seenGames.has(gameKey)) continue;
    seenGames.add(gameKey);

    const genre_l1 = row.genre_l1?.trim() || "Uncategorized";
    const groupKey = JSON.stringify([timestamp, genre_l1]);
    const point = grouped.get(groupKey) ?? {
      scraped_at: row.scraped_at,
      genre_l1,
      total_players: 0,
      squared_players: 0,
      game_count: 0,
    };
    point.total_players += row.current_player_count;
    point.squared_players += row.current_player_count ** 2;
    point.game_count += 1;
    grouped.set(groupKey, point);
  }

  return [...grouped.values()]
    .map(({ scraped_at, genre_l1, total_players, squared_players, game_count }) => ({
      scraped_at,
      genre_l1,
      hhi: total_players > 0 ? (squared_players / total_players ** 2) * 10_000 : null,
      total_players,
      game_count,
    }))
    .sort(
      (a, b) =>
        Date.parse(a.scraped_at) - Date.parse(b.scraped_at) ||
        a.genre_l1.localeCompare(b.genre_l1),
    );
}

/** Genre-combination popularity per scrape pass, deduplicated across categories. */
export async function getGenreCombinationTrend(
  fromUtc: string,
  toUtc: string,
  pageSize = 5000,
): Promise<GenreCombinationTrendPoint[]> {
  type TrendRow = Pick<
    GameStatRow,
    "universe_id" | "genre_l1" | "current_player_count" | "scraped_at"
  >;
  const allRows: TrendRow[] = [];
  let page = 0;
  let offset = 0;
  let totalCount: number | null = null;

  while (true) {
    const { data, error, count } = await supabase
      .from("game_stats")
      .select("universe_id, chart_category, genre_l1, current_player_count, scraped_at", {
        count: page === 0 ? "exact" : undefined,
      })
      .gte("scraped_at", fromUtc)
      .lt("scraped_at", toUtc)
      .order("scraped_at", { ascending: true })
      .order("universe_id", { ascending: true })
      .order("chart_category", { ascending: true })
      .range(offset, offset + pageSize - 1);

    if (error) throw error;
    if (page === 0) totalCount = count ?? null;
    const rows = (data ?? []) as TrendRow[];
    if (rows.length === 0) break;
    allRows.push(...rows);
    offset += rows.length;
    if (totalCount !== null && offset >= totalCount) break;
    page += 1;
  }

  const enrichment = await fetchGenreLabels(allRows.map((row) => row.universe_id));
  const seenGames = new Set<string>();
  const grouped = new Map<string, GenreCombinationTrendPoint>();
  for (const row of allRows) {
    const timestamp = Date.parse(row.scraped_at);
    const passGameKey = `${timestamp}\u0000${row.universe_id}`;
    if (seenGames.has(passGameKey)) continue;
    seenGames.add(passGameKey);

    const labels = enrichment.get(row.universe_id);
    const genre_l1 = row.genre_l1 || labels?.genre_l1 || "Uncategorized";
    const genre_l2 = labels?.genre_l2?.trim();
    if (!genre_l2) continue;

    const key = JSON.stringify([timestamp, genre_l1, genre_l2]);
    const point = grouped.get(key) ?? {
      scraped_at: row.scraped_at,
      genre_l1,
      genre_l2,
      total_players: 0,
      game_count: 0,
    };
    point.total_players += row.current_player_count;
    point.game_count += 1;
    grouped.set(key, point);
  }

  return [...grouped.values()].sort(
    (a, b) =>
      Date.parse(a.scraped_at) - Date.parse(b.scraped_at) ||
      a.genre_l1.localeCompare(b.genre_l1) ||
      a.genre_l2.localeCompare(b.genre_l2),
  );
}

/** Current genre rankings and their closest archived comparison from the same range window. */
export async function getGenreRankingComparison(
  range?: HistoryRangeKey | string,
): Promise<GenreRankingComparison | null> {
  const rng = range ?? DEFAULT_HISTORY_RANGE;
  const latest = await getLatestSnapshots();
  const categories = Object.entries(latest);
  if (categories.length === 0) {
    return null;
  }

  const { fromUtc, toUtc } = resolveHistoryRange(rng);
  const currentAt = new Date(toUtc).toISOString();
  // Compute the comparison window start: same duration back from currentAt
  const comparisonWindowMs = toUtc === fromUtc ? 0 : 7 * 24 * 60 * 60 * 1000; // 7 days
  const comparisonCutoff = new Date(Date.parse(currentAt) - comparisonWindowMs).toISOString();
  let page = 0;
  const snapshots = await Promise.all(
    categories.map(async ([category, info]) => {
      const currentRows = await supabase
        .from("game_stats")
        .select("universe_id, chart_category, genre_l1, current_player_count, scraped_at", {
          count: page === 0 ? "exact" : undefined,
        })
        .gte("scraped_at", fromUtc)
        .lt("scraped_at", toUtc)
        .order("scraped_at", { ascending: true })
        .order("universe_id", { ascending: true })
        .order("chart_category", { ascending: true })
        .range(0, 5000 - 1);
      if (currentRows.error) throw currentRows.error;
      // Find the latest scrape at or within the window for this category
      const latestRow = (currentRows?.data ?? []) as GameStatRow[];
      const currentAtForCategory = latestRow.length > 0 ? latestRow[latestRow.length - 1].scraped_at : info.scraped_at;
      // Fetch the previous observation: latest snapshot at least 7 days before currentAtForCategory
      const { data: prevData, error: prevError } = await supabase
        .from("game_stats")
        .select("universe_id, chart_category, genre_l1, current_player_count, scraped_at")
        .eq("chart_category", category)
        .lt("scraped_at", currentAtForCategory)
        .order("scraped_at", { ascending: false })
        .limit(1);
      if (prevError) throw prevError;
      const previousRows = prevData?.[0] ? await fetchSnapshotRows(category, prevData[0].scraped_at) : [];
      return { category, currentRows: (currentRows?.data ?? []) as GameStatRow[], previousRows, previousAt: prevData?.[0]?.scraped_at ?? null };
    }),
  );

  const currentRows = snapshots.flatMap((snapshot) => snapshot.currentRows);
  const previousRows = snapshots.flatMap((snapshot) => snapshot.previousRows);
  const previousAt = snapshots.reduce<string | null>(
    (max, snapshot) =>
      snapshot.previousAt && (!max || snapshot.previousAt > max) ? snapshot.previousAt : max,
    null,
  );
  const enrichment = await fetchGenreLabels([
    ...currentRows.map((row) => row.universe_id),
    ...previousRows.map((row) => row.universe_id),
  ]);

  return {
    currentAt,
    previousAt,
    previousByCategory: Object.fromEntries(snapshots.map((s) => [s.category, s.previousAt])),
    genres: {
      current: aggregateGenreRankings(currentRows, enrichment, false),
      previous: aggregateGenreRankings(previousRows, enrichment, false),
    },
    combinations: {
      current: aggregateGenreRankings(currentRows, enrichment, true),
      previous: aggregateGenreRankings(previousRows, enrichment, true),
    },
  };
}

async function fetchGenreLabels(
  universeIds: number[],
): Promise<Map<number, Pick<GameEnrichment, "genre_l1" | "genre_l2">>> {
  const uniqueIds = [...new Set(universeIds)];
  const labels = new Map<number, Pick<GameEnrichment, "genre_l1" | "genre_l2">>();

  for (let offset = 0; offset < uniqueIds.length; offset += 500) {
    const { data, error } = await supabase
      .from("game_enrichment")
      .select("universe_id, genre_l1, genre_l2")
      .in("universe_id", uniqueIds.slice(offset, offset + 500));
    if (error) throw error;
    for (const row of (data ?? []) as Pick<
      GameEnrichment,
      "universe_id" | "genre_l1" | "genre_l2"
    >[]) {
      labels.set(row.universe_id, row);
    }
  }
  return labels;
}

function aggregateGenreRankings(
  rows: GameStatRow[],
  enrichment: Map<number, Pick<GameEnrichment, "genre_l1" | "genre_l2">>,
  combinationsOnly: boolean,
): GenreRankingEntry[] {
  const latestByGame = new Map<number, GameStatRow>();
  for (const row of rows) {
    const current = latestByGame.get(row.universe_id);
    if (!current || row.scraped_at > current.scraped_at) {
      latestByGame.set(row.universe_id, row);
    }
  }

  const grouped = new Map<
    string,
    Omit<GenreRankingEntry, "rank">
  >();
  for (const row of latestByGame.values()) {
    const labels = enrichment.get(row.universe_id);
    const genre_l1 = row.genre_l1 || labels?.genre_l1 || "Uncategorized";
    const genre_l2 = labels?.genre_l2?.trim() || null;
    if (combinationsOnly && !genre_l2) continue;
    const key = combinationsOnly ? JSON.stringify([genre_l1, genre_l2]) : genre_l1;
    const current = grouped.get(key) ?? {
      key,
      genre_l1,
      genre_l2: combinationsOnly ? genre_l2 : null,
      total_players: 0,
      game_count: 0,
    };
    current.total_players += row.current_player_count;
    current.game_count += 1;
    grouped.set(key, current);
  }

  return [...grouped.values()]
    .sort((a, b) => b.total_players - a.total_players || a.key.localeCompare(b.key))
    .map((entry, index) => ({ ...entry, rank: index + 1 }));
}

/** Aggregate total players and game count per genre_l1 within a UTC window.
 * Games appearing in multiple categories are deduplicated per pass (each game
 * counted once per scrape pass). Returns top N genres sorted by total players.
 */
export async function getGenreStats(
  fromUtc: string,
  toUtc: string,
  limit = 10,
): Promise<{ genre: string; totalPlayers: number; gameCount: number }[]> {
  const points = await getGenreTrend(fromUtc, toUtc);

  // Group points by genre, summing total_players and game_count per pass.
  // Each point already contains game_count for that pass/genre combination.
  const genreMap = new Map<string, { totalPlayers: number; totalGameCount: number }>();
  for (const p of points) {
    const genre = p.genre_l1 || "Uncategorized";
    const cur = genreMap.get(genre) || { totalPlayers: 0, totalGameCount: 0 };
    cur.totalPlayers += p.total_players;
    cur.totalGameCount += p.game_count;
    genreMap.set(genre, cur);
  }

  // Convert to array and sort by total players desc.
  const results = Array.from(genreMap.entries()).map(([genre, stats]) => ({
    genre,
    totalPlayers: stats.totalPlayers,
    gameCount: stats.totalGameCount,
  }));
  results.sort((a, b) => b.totalPlayers - a.totalPlayers);

  return results.slice(0, limit);
}

/** Get available history range keys and labels for the UI range toggle. */
export function getHistoryRanges(): Readonly<{
  key: string;
  label: string;
  hours: number;
}[]> {
  return HISTORY_RANGES;
}

/** Format a history range key label for display. Supports both HistoryRangeKey and GenreRangeKey. */
export function formatRangeLabel(key: string): string {
  // Check HISTORY_RANGES first (includes 3h), then GENRE_RANGES (excludes 3h)
  return (
    HISTORY_RANGES.find((r) => r.key === key)?.label ??
    key
  );
}

function aggregateGenrePasses(
  rows: Pick<GameStatRow, "universe_id" | "genre_l1" | "current_player_count" | "scraped_at">[],
  seenUniverse = new Set<string>(),
): GenreTrendPoint[] {
  // Collapse one row per game per pass, even when category duplicates fall
  // on different pages.
  // Categories list mostly different games, but a game appearing in several
  // categories must not inflate its genre's total. A game carries one genre_l1
  // across categories (verified against the data), so the first row is fine.
  const genreByPass = new Map<
    string,
    { players: number; count: number; scraped_at: string; genre_l1: string }
  >();
  for (const r of rows) {
    const timestamp = Date.parse(r.scraped_at);
    const passUniverse = `${timestamp}|${r.universe_id}`;
    if (seenUniverse.has(passUniverse)) continue;
    seenUniverse.add(passUniverse);
    const genre = r.genre_l1 || "Uncategorized";
    const passGenre = JSON.stringify([timestamp, genre]);
    const acc = genreByPass.get(passGenre) ?? {
      players: 0,
      count: 0,
      scraped_at: new Date(timestamp).toISOString(),
      genre_l1: genre,
    };
    acc.players += r.current_player_count;
    acc.count += 1;
    genreByPass.set(passGenre, acc);
  }
  return [...genreByPass.values()].map((acc) => ({
    scraped_at: acc.scraped_at,
    genre_l1: acc.genre_l1,
    total_players: acc.players,
    game_count: acc.count,
  }));
}

/** Growth result for one game across all chart categories. */
export interface GameGrowth {
  universe_id: number;
  game_name: string;
  category: string;
  first_players: number;
  last_players: number;
  player_delta: number;
  growth_rate: number | null; // signed % change, null when first_players === 0
  /** Timestamps of the compared observations. Equal when a game was only seen once. */
  first_scraped_at: string;
  last_scraped_at: string;
}

/** Matched-cohort growth for one genre across all tracked chart categories. */
export interface GenreMarketGrowth {
  genre_l1: string;
  baseline_players: number;
  current_players: number;
  player_delta: number;
  growth_rate: number | null;
  market_growth_rate: number | null;
  percentage_point_difference: number | null;
  relative_growth_rate: number | null;
  game_count: number;
}

export interface GenreGameGrowth {
  genre_l1: string;
  games: GameGrowth[];
}

/** Growth across games observed at two distinct times in the selected window. */
export interface TrackedMarketGrowth {
  baseline_players: number;
  current_players: number;
  player_delta: number;
  growth_rate: number | null;
  game_count: number;
}

/**
 * Compute per-game growth across all chart categories within a UTC window.
 * For each universe, compare its earliest and latest observations in the window.
 * When a game appears in multiple categories at the same timestamp, the row
 * with the highest player count wins (category name breaks exact ties) — the
 * counts repeat across categories, so this keeps the freshest scrape of that
 * pass without letting chart membership inflate the change.
 *
 * Returns top N growers and losers plus matched-cohort genre and market growth.
 * Also returns up to five matched growers and losers per baseline genre.
 */
export async function getGameGrowth(
  fromUtc: string,
  toUtc: string,
  limit = 20,
): Promise<{
  growers: GameGrowth[];
  losers: GameGrowth[];
  market: TrackedMarketGrowth;
  byGenre: GenreMarketGrowth[];
  gamesByGenre: GenreGameGrowth[];
}> {
  // 1. Fetch every row in the window, paginated.
  const allRows: GameStatRow[] = [];
  let page = 0;
  while (true) {
    const { data, error } = await supabase
      .from("game_stats")
      .select(
        "universe_id, chart_category, game_name, genre_l1, current_player_count, scraped_at",
      )
      .gte("scraped_at", fromUtc)
      .lt("scraped_at", toUtc)
      .order("scraped_at", { ascending: true })
      .range(page * 5000, page * 5000 + 5000 - 1);

    if (error) throw error;
    const rows = (data ?? []) as GameStatRow[];
    if (rows.length === 0) break;
    allRows.push(...rows);
    if (rows.length < 5000) break;
    page += 1;
  }

  // 2. Per-game endpoint dedupe. The map holds one first/last observation pair
  //    for each universe_id, regardless of how many chart categories contain it.
  const gameMap = new Map<number, {
    firstPlayers: number;
    lastPlayers: number;
    category: string;
    firstScraped: string;
    lastScraped: string;
    game_name: string;
    genre_l1: string | null;
    firstGenre: string | null;
    firstCategory: string;
  }>();

  for (const row of allRows) {
    const uid = row.universe_id;
    const entry = gameMap.get(uid);
    if (!entry) {
      // First time seeing this game: initialize with this row as both first and last.
      gameMap.set(uid, {
        firstPlayers: row.current_player_count,
        lastPlayers: row.current_player_count,
        category: row.chart_category,
        firstScraped: row.scraped_at,
        lastScraped: row.scraped_at,
        game_name: row.game_name,
        genre_l1: row.genre_l1,
        firstGenre: row.genre_l1,
        firstCategory: row.chart_category,
      });
    } else {
      // Compare this row against the stored first/last and update if needed.
      if (
        row.scraped_at < entry.firstScraped ||
        (row.scraped_at === entry.firstScraped &&
          (row.current_player_count > entry.firstPlayers ||
            (row.current_player_count === entry.firstPlayers &&
              row.chart_category.localeCompare(entry.firstCategory) < 0)))
      ) {
        entry.firstPlayers = row.current_player_count;
        entry.firstScraped = row.scraped_at;
        entry.firstGenre = row.genre_l1;
        entry.firstCategory = row.chart_category;
      }
      if (
        row.scraped_at > entry.lastScraped ||
        (row.scraped_at === entry.lastScraped &&
          (row.current_player_count > entry.lastPlayers ||
            (row.current_player_count === entry.lastPlayers &&
              row.chart_category.localeCompare(entry.category) < 0)))
      ) {
        entry.lastPlayers = row.current_player_count;
        entry.lastScraped = row.scraped_at;
        entry.category = row.chart_category; // last category seen = the one with widest window
        entry.game_name = row.game_name;
        entry.genre_l1 = row.genre_l1;
      }
    }
  }

  // 3. Compute per-game delta and growth_rate.
  type ScoredGame = {
    universe_id: number;
    game_name: string;
    category: string;
    genre_l1: string | null;
    player_delta: number;
    growth_rate: number | null;
    first_players: number;
    last_players: number;
    first_scraped_at: string;
    last_scraped_at: string;
  };
  const scored: ScoredGame[] = [];
  for (const [uid, entry] of gameMap) {
    const delta = entry.lastPlayers - entry.firstPlayers;
    const growthRate = entry.firstPlayers === 0 ? null : Math.round((delta / entry.firstPlayers) * 1000) / 10; // one decimal % as integer * 10
    scored.push({
      universe_id: uid,
      game_name: entry.game_name ?? `Game ${uid}`,
      category: entry.category,
      genre_l1: entry.genre_l1,
      player_delta: delta,
      growth_rate: growthRate,
      first_players: entry.firstPlayers,
      last_players: entry.lastPlayers,
      first_scraped_at: entry.firstScraped,
      last_scraped_at: entry.lastScraped,
    });
  }

  // 4. Sort: growers by growth_rate desc, losers by growth_rate asc.
  const compareGrowthRateDesc = (a: ScoredGame, b: ScoredGame) =>
    b.growth_rate! - a.growth_rate!;
  const compareGrowthRateAsc = (a: ScoredGame, b: ScoredGame) =>
    (a.growth_rate ?? 0) - (b.growth_rate ?? 0);

  const growers = scored
    .filter((g) => g.growth_rate !== null && g.growth_rate > 0)
    .sort(compareGrowthRateDesc)
    .slice(0, limit)
    .map((g) => ({
      universe_id: g.universe_id,
      game_name: g.game_name,
      category: g.category,
      first_players: gameMap.get(g.universe_id)!.firstPlayers,
      last_players: gameMap.get(g.universe_id)!.lastPlayers,
      player_delta: g.player_delta,
      growth_rate: g.growth_rate,
      first_scraped_at: g.first_scraped_at,
      last_scraped_at: g.last_scraped_at,
    }));

  const losers = scored
    .filter((g) => g.growth_rate !== null && g.growth_rate < 0)
    .sort(compareGrowthRateAsc)
    .slice(0, limit)
    .map((g) => ({
      universe_id: g.universe_id,
      game_name: g.game_name,
      category: g.category,
      first_players: gameMap.get(g.universe_id)!.firstPlayers,
      last_players: gameMap.get(g.universe_id)!.lastPlayers,
      player_delta: g.player_delta,
      growth_rate: g.growth_rate,
      first_scraped_at: g.first_scraped_at,
      last_scraped_at: g.last_scraped_at,
    }));

  // Only games observed at distinct times contribute; absent endpoints are
  // unavailable, not zero-player observations.
  const matchedGames = scored.filter((game) => game.first_scraped_at < game.last_scraped_at);
  const marketBaseline = matchedGames.reduce((sum, game) => sum + game.first_players, 0);
  const marketCurrent = matchedGames.reduce((sum, game) => sum + game.last_players, 0);
  const marketDelta = marketCurrent - marketBaseline;
  const marketRate =
    marketBaseline === 0 ? null : Math.round((marketDelta / marketBaseline) * 1000) / 10;
  const market: TrackedMarketGrowth = {
    baseline_players: marketBaseline,
    current_players: marketCurrent,
    player_delta: marketDelta,
    growth_rate: marketRate,
    game_count: matchedGames.length,
  };

  // Genre membership is held at the baseline observation for a stable cohort.
  const genreMap = new Map<string, { baseline: number; current: number; gameCount: number }>();
  for (const g of matchedGames) {
    const genre = gameMap.get(g.universe_id)!.firstGenre || "Uncategorized";
    const cur = genreMap.get(genre) || { baseline: 0, current: 0, gameCount: 0 };
    cur.baseline += g.first_players;
    cur.current += g.last_players;
    cur.gameCount += 1;
    genreMap.set(genre, cur);
  }

  const byGenre: GenreMarketGrowth[] = [];
  for (const [genre_l1, stats] of genreMap.entries()) {
    const playerDelta = stats.current - stats.baseline;
    const genreRate =
      stats.baseline === 0 ? null : (playerDelta / stats.baseline) * 100;
    const percentagePointDifference =
      genreRate === null || marketBaseline === 0
        ? null
        : Math.round((genreRate - marketDelta / marketBaseline * 100) * 10) / 10;
    const relativeGrowthRate =
      stats.baseline === 0 || marketBaseline === 0 || marketCurrent === 0
        ? null
        : Math.round(
            ((stats.current / stats.baseline) / (marketCurrent / marketBaseline) - 1) *
              1000,
          ) / 10;
    byGenre.push({
      genre_l1,
      baseline_players: stats.baseline,
      current_players: stats.current,
      player_delta: playerDelta,
      growth_rate:
        genreRate === null ? null : Math.round(genreRate * 10) / 10,
      market_growth_rate: marketRate,
      percentage_point_difference: percentagePointDifference,
      relative_growth_rate: relativeGrowthRate,
      game_count: stats.gameCount,
    });
  }

  byGenre.sort((a, b) => b.player_delta - a.player_delta);

  const gamesByGenreMap = new Map<string, ScoredGame[]>();
  for (const game of matchedGames) {
    const genre = gameMap.get(game.universe_id)!.firstGenre || "Uncategorized";
    const genreGames = gamesByGenreMap.get(genre) ?? [];
    genreGames.push(game);
    gamesByGenreMap.set(genre, genreGames);
  }

  const gamesByGenre: GenreGameGrowth[] = [...gamesByGenreMap.entries()].map(
    ([genre_l1, games]) => ({
      genre_l1,
      games: [
        ...games
          .filter((game) => game.growth_rate !== null && game.growth_rate > 0)
          .sort(compareGrowthRateDesc),
        ...games
          .filter((game) => game.growth_rate !== null && game.growth_rate < 0)
          .sort(compareGrowthRateAsc),
      ]
        .slice(0, 5)
        .map((game) => ({
          universe_id: game.universe_id,
          game_name: game.game_name,
          category: game.category,
          first_players: game.first_players,
          last_players: game.last_players,
          player_delta: game.player_delta,
          growth_rate: game.growth_rate,
          first_scraped_at: game.first_scraped_at,
          last_scraped_at: game.last_scraped_at,
        })),
    }),
  );

  return { growers, losers, market, byGenre, gamesByGenre };
}

// Helper maps populated after the growth read (lazy, only used for mock).
export let rowGameNameByUniverse = new Map<number, string>();
export let rowGenreByUniverse = new Map<number, string>();
