import { beforeEach, describe, expect, it, vi } from "vitest";
import { getGenreCombinationTrend } from "./queries";

const mockState = vi.hoisted(() => ({
  gameRows: [] as Array<Record<string, unknown>>,
  enrichmentRows: [] as Array<Record<string, unknown>>,
}));

vi.mock("./supabase", () => ({
  supabase: {
    from(table: string) {
      const builder: Record<string, (...args: any[]) => any> = {};
      builder.select = () => builder;
      builder.gte = () => builder;
      builder.lt = () => builder;
      builder.order = () => builder;
      builder.range = (start: number, end: number) =>
        Promise.resolve({ data: mockState.gameRows.slice(start, end + 1), error: null });
      builder.in = (_column: string, ids: number[]) =>
        Promise.resolve({
          data: mockState.enrichmentRows.filter((row) => ids.includes(row.universe_id as number)),
          error: null,
        });
      return table === "game_stats" || table === "game_enrichment" ? builder : null;
    },
  },
}));

describe("getGenreCombinationTrend", () => {
  beforeEach(() => {
    mockState.gameRows = [];
    mockState.enrichmentRows = [];
  });

  it("aggregates genre pairs by scrape pass and counts cross-category games once", async () => {
    mockState.gameRows.push(
      { universe_id: 1, genre_l1: "Action", current_player_count: 100, scraped_at: "2026-01-01T00:00:00Z" },
      { universe_id: 1, genre_l1: "Action", current_player_count: 100, scraped_at: "2026-01-01T00:00:00Z" },
      { universe_id: 2, genre_l1: "Action", current_player_count: 50, scraped_at: "2026-01-01T00:00:00Z" },
      { universe_id: 3, genre_l1: "Strategy", current_player_count: 80, scraped_at: "2026-01-01T00:00:00Z" },
      { universe_id: 4, genre_l1: null, current_player_count: 20, scraped_at: "2026-01-01T00:00:00Z" },
      { universe_id: 1, genre_l1: "Action", current_player_count: 120, scraped_at: "2026-01-01T01:00:00Z" },
    );
    mockState.enrichmentRows.push(
      { universe_id: 1, genre_l1: "Action", genre_l2: "Fighting" },
      { universe_id: 2, genre_l1: "Action", genre_l2: "Fighting" },
      { universe_id: 3, genre_l1: "Strategy", genre_l2: null },
      { universe_id: 4, genre_l1: "Other", genre_l2: "Arcade" },
    );

    const result = await getGenreCombinationTrend(
      "2026-01-01T00:00:00Z",
      "2026-01-02T00:00:00Z",
    );

    expect(result).toEqual([
      {
        scraped_at: "2026-01-01T00:00:00Z",
        genre_l1: "Action",
        genre_l2: "Fighting",
        total_players: 150,
        game_count: 2,
      },
      {
        scraped_at: "2026-01-01T00:00:00Z",
        genre_l1: "Other",
        genre_l2: "Arcade",
        total_players: 20,
        game_count: 1,
      },
      {
        scraped_at: "2026-01-01T01:00:00Z",
        genre_l1: "Action",
        genre_l2: "Fighting",
        total_players: 120,
        game_count: 1,
      },
    ]);
  });
});
