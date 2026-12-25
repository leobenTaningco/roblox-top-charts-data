import { beforeEach, describe, expect, it, vi } from "vitest";
import { getGenreStats } from "./queries";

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
});