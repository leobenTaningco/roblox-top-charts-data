import { supabase } from "./supabase";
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
