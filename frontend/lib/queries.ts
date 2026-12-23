import { supabase } from "./supabase";
import { HISTORY_RANGES, type HistoryRangeKey } from "./types";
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

/** The latest snapshot timestamps per category (row counts included). */
export async function getLatestSnapshots(): Promise<Record<string, SnapshotInfo>> {
  const { data, error } = await supabase
    .from("game_stats")
    .select("chart_category, scraped_at")
    .order("scraped_at", { ascending: false })
    .limit(400);

  if (error) throw error;

  // First occurrence of each category is its latest snapshot; count rows per timestamp.
  const counts = new Map<string, number>();
  const latest = new Map<string, string>();
  for (const row of data as { chart_category: string; scraped_at: string }[]) {
    counts.set(row.scraped_at, (counts.get(row.scraped_at) ?? 0) + 1);
    if (!latest.has(row.chart_category)) latest.set(row.chart_category, row.scraped_at);
  }
  const result: Record<string, SnapshotInfo> = {};
  for (const [category, scrapedAt] of latest) {
    result[category] = { scraped_at: scrapedAt, row_count: counts.get(scrapedAt) ?? 0 };
  }
  return result;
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
        exited.push({ universe_id: before.universe_id, game_name: before.game_name, last_player_count: before.current_player_count });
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
export function resolveHistoryRange(range: HistoryRangeKey): { fromUtc: string; toUtc: string } {
  const hours = HISTORY_RANGES.find((r) => r.key === range)?.hours ?? 72;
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
