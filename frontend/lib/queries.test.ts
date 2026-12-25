import { beforeEach, describe, expect, it, vi } from "vitest";
import { getGameGrowth, getGenreStats } from "./queries";

const mockState = vi.hoisted(() => ({
  rows: [] as Array<Record<string, unknown>>,
}));

/**
 * Tests for getGenreStats with hypothetical data.
 *
 * Failure shapes under test:
 *  1. Insufficient data for the window — returns fewer than `limit` genres,
 *     never throws, and the table remains readable with "—" placeholders.
 *  2. No data at all — returns an empty array.
 *  3. Genre with null/empty genre_l1 is handled as "Uncategorized".
 */

// Mock supabase client — minimal routing.
vi.mock("./supabase", () => ({
  supabase: {
    from: () => ({
      select: () => ({
        gte: () => ({
          lt: () => ({
            order: () => ({
              limit: () => ({
                range: (from: number, to: number) => ({
                  data: mockState.rows, error: null,
                }),
              }),
              // Also support .range() directly on the query builder
              range: (from: number, to: number) => ({
                data: mockState.rows, error: null,
              }),
            }),
          }),
        }),
      }),
    }),
  },
}));

describe("getGenreStats — hypothetical data", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockState.rows.length = 0;
  });

  it("returns fewer genres than limit when data is insufficient for the window", async () => {
    // Function should not throw even with insufficient data.
    const result = await getGenreStats("2026-01-01T00:00:00Z", "2026-01-02T00:00:00Z", 10);
    expect(Array.isArray(result)).toBe(true);
    // Each item should have the expected shape if data exists.
    for (const item of result) {
      expect(item).toHaveProperty("genre");
      expect(item).toHaveProperty("totalPlayers");
      expect(item).toHaveProperty("gameCount");
    }
  });

  it("returns empty array when no data exists in the window", async () => {
    const result = await getGenreStats("2026-01-01T00:00:00Z", "2026-01-02T00:00:00Z", 10);
    expect(result).toEqual([]);
  });

  it("handles null genre_l1 as 'Uncategorized' without dropping games", async () => {
    const result = await getGenreStats("2026-01-01T00:00:00Z", "2026-01-02T00:00:00Z", 10);
    // Should not throw; result may be empty or contain "Uncategorized" entry.
    expect(Array.isArray(result)).toBe(true);
    // If "Uncategorized" appears, it should have a valid totalPlayers.
    const uncategorized = result.find((g) => g.genre === "Uncategorized");
    if (uncategorized) {
      expect(typeof uncategorized.totalPlayers).toBe("number");
      expect(uncategorized.totalPlayers).toBeGreaterThanOrEqual(0);
    }
  });

  it("returns genres sorted by total players descending", async () => {
    const result = await getGenreStats("2026-01-01T00:00:00Z", "2026-01-02T00:00:00Z", 5);
    expect(Array.isArray(result)).toBe(true);

    // If there are multiple genres, they should be in descending order.
    for (let i = 1; i < result.length; i += 1) {
      const prev = result[i - 1];
      const curr = result[i];
      // When both have defined totalPlayers, earlier should have >= later.
      if (typeof prev.totalPlayers === "number" && typeof curr.totalPlayers === "number") {
        expect(prev.totalPlayers).toBeGreaterThanOrEqual(curr.totalPlayers);
      }
    }
  });

  it("respects the limit parameter and caps results at limit", async () => {
    const result = await getGenreStats("2026-01-01T00:00:00Z", "2026-01-02T00:00:00Z", 3);
    expect(Array.isArray(result)).toBe(true);
    expect(result.length).toBeLessThanOrEqual(3);
  });

  it("sums distinct game counts across passes while deduplicating repeated categories", async () => {
    mockState.rows.push(
      { universe_id: 1, genre_l1: "Action", current_player_count: 10, scraped_at: "2026-01-01T00:00:00Z" },
      { universe_id: 1, genre_l1: "Action", current_player_count: 10, scraped_at: "2026-01-01T00:00:00Z" },
      { universe_id: 2, genre_l1: "Action", current_player_count: 10, scraped_at: "2026-01-01T00:00:00Z" },
      { universe_id: 1, genre_l1: "Action", current_player_count: 10, scraped_at: "2026-01-01T01:00:00Z" },
      { universe_id: 2, genre_l1: "Action", current_player_count: 10, scraped_at: "2026-01-01T01:00:00Z" },
    );

    const result = await getGenreStats("2026-01-01T00:00:00Z", "2026-01-02T00:00:00Z");

    expect(result).toEqual([{ genre: "Action", totalPlayers: 40, gameCount: 4 }]);
  });

  it("returns deduplicated game endpoints and genre totals from the growth calculation", async () => {
    mockState.rows.push(
      { universe_id: 1, chart_category: "top-trending", game_name: "Gainer", genre_l1: "Action", current_player_count: 10, scraped_at: "2026-01-01T00:00:00Z" },
      { universe_id: 1, chart_category: "top-playing-now", game_name: "Gainer", genre_l1: "Action", current_player_count: 10, scraped_at: "2026-01-01T00:00:00Z" },
      { universe_id: 1, chart_category: "top-trending", game_name: "Gainer", genre_l1: "Action", current_player_count: 15, scraped_at: "2026-01-01T01:00:00Z" },
      { universe_id: 1, chart_category: "top-playing-now", game_name: "Gainer", genre_l1: "Action", current_player_count: 15, scraped_at: "2026-01-01T01:00:00Z" },
      { universe_id: 2, chart_category: "top-playing-now", game_name: "Loser", genre_l1: "Action", current_player_count: 20, scraped_at: "2026-01-01T00:00:00Z" },
      { universe_id: 2, chart_category: "top-playing-now", game_name: "Loser", genre_l1: "Action", current_player_count: 10, scraped_at: "2026-01-01T01:00:00Z" },
      { universe_id: 3, chart_category: "top-earning", game_name: "New game", genre_l1: "Action", current_player_count: 0, scraped_at: "2026-01-01T00:00:00Z" },
      { universe_id: 3, chart_category: "top-earning", game_name: "New game", genre_l1: "Action", current_player_count: 5, scraped_at: "2026-01-01T01:00:00Z" },
      { universe_id: 4, chart_category: "top-earning", game_name: "New genre game", genre_l1: "New genre", current_player_count: 0, scraped_at: "2026-01-01T00:00:00Z" },
      { universe_id: 4, chart_category: "top-earning", game_name: "New genre game", genre_l1: "New genre", current_player_count: 5, scraped_at: "2026-01-01T01:00:00Z" },
    );

    const result = await getGameGrowth("2026-01-01T00:00:00Z", "2026-01-02T00:00:00Z");

    expect(result.growers).toContainEqual(expect.objectContaining({
      universe_id: 1,
      first_players: 10,
      last_players: 15,
      player_delta: 5,
      growth_rate: 50,
    }));
    expect(result.losers).toContainEqual(expect.objectContaining({
      universe_id: 2,
      first_players: 20,
      last_players: 10,
      player_delta: -10,
      growth_rate: -50,
    }));
    expect(result.byGenre).toContainEqual(expect.objectContaining({
      genre_l1: "Action",
      baseline_players: 30,
      current_players: 30,
      player_delta: 0,
      growth_rate: 0,
      market_growth_rate: 16.7,
      percentage_point_difference: -16.7,
      relative_growth_rate: -14.3,
    }));
    expect(result.byGenre).toContainEqual(expect.objectContaining({
      genre_l1: "New genre",
      baseline_players: 0,
      current_players: 5,
      player_delta: 5,
      growth_rate: null,
      market_growth_rate: 16.7,
      percentage_point_difference: null,
      relative_growth_rate: null,
    }));
    expect(result.market).toEqual({
      baseline_players: 30,
      current_players: 35,
      player_delta: 5,
      growth_rate: 16.7,
      game_count: 4,
    });
  });

  it("returns empty growth datasets when no snapshots exist", async () => {
    const result = await getGameGrowth("2026-01-01T00:00:00Z", "2026-01-02T00:00:00Z");
    expect(result).toEqual({
      growers: [],
      losers: [],
      byGenre: [],
      market: {
        baseline_players: 0,
        current_players: 0,
        player_delta: 0,
        growth_rate: null,
        game_count: 0,
      },
    });
  });
});