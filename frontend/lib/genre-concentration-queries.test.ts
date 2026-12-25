import { beforeEach, describe, expect, it, vi } from "vitest";
import { getGenreConcentrationTrend } from "./queries";

const mockState = vi.hoisted(() => ({
  rows: [] as Array<Record<string, unknown>>,
}));

vi.mock("./supabase", () => ({
  supabase: {
    from() {
      const builder: Record<string, (...args: any[]) => any> = {};
      builder.select = () => builder;
      builder.gte = () => builder;
      builder.lt = () => builder;
      builder.order = () => builder;
      builder.range = (start: number, end: number) =>
        Promise.resolve({ data: mockState.rows.slice(start, end + 1), error: null });
      return builder;
    },
  },
}));

describe("getGenreConcentrationTrend", () => {
  beforeEach(() => {
    mockState.rows = [];
  });

  it("deduplicates games across categories within each pass, including across pages", async () => {
    mockState.rows.push(
      { universe_id: 1, chart_category: "a", genre_l1: "Action", current_player_count: 50, scraped_at: "2026-01-01T00:00:00Z" },
      { universe_id: 2, chart_category: "a", genre_l1: "Action", current_player_count: 50, scraped_at: "2026-01-01T00:00:00Z" },
      { universe_id: 1, chart_category: "b", genre_l1: "Action", current_player_count: 50, scraped_at: "2026-01-01T00:00:00Z" },
    );

    const result = await getGenreConcentrationTrend(
      "2026-01-01T00:00:00Z",
      "2026-01-02T00:00:00Z",
      2,
    );

    expect(result).toEqual([
      {
        scraped_at: "2026-01-01T00:00:00Z",
        genre_l1: "Action",
        hhi: 5000,
        total_players: 100,
        game_count: 2,
      },
    ]);
  });

  it("calculates known unequal shares and counts zero-player games without adding concentration", async () => {
    mockState.rows.push(
      { universe_id: 1, chart_category: "a", genre_l1: "Action", current_player_count: 75, scraped_at: "2026-01-01T00:00:00Z" },
      { universe_id: 2, chart_category: "a", genre_l1: "Action", current_player_count: 25, scraped_at: "2026-01-01T00:00:00Z" },
      { universe_id: 3, chart_category: "a", genre_l1: "Action", current_player_count: 0, scraped_at: "2026-01-01T00:00:00Z" },
    );

    const result = await getGenreConcentrationTrend(
      "2026-01-01T00:00:00Z",
      "2026-01-02T00:00:00Z",
    );

    expect(result).toEqual([
      {
        scraped_at: "2026-01-01T00:00:00Z",
        genre_l1: "Action",
        hhi: 6250,
        total_players: 100,
        game_count: 3,
      },
    ]);
  });

  it("returns null HHI for an all-zero genre and treats blank genres as Uncategorized", async () => {
    mockState.rows.push(
      { universe_id: 1, chart_category: "a", genre_l1: "  ", current_player_count: 0, scraped_at: "2026-01-01T00:00:00Z" },
      { universe_id: 2, chart_category: "a", genre_l1: null, current_player_count: 0, scraped_at: "2026-01-01T00:00:00Z" },
    );

    const result = await getGenreConcentrationTrend(
      "2026-01-01T00:00:00Z",
      "2026-01-02T00:00:00Z",
    );

    expect(result).toEqual([
      {
        scraped_at: "2026-01-01T00:00:00Z",
        genre_l1: "Uncategorized",
        hhi: null,
        total_players: 0,
        game_count: 2,
      },
    ]);
  });

  it("reports 10,000 for a single tracked game and calculates each snapshot independently", async () => {
    mockState.rows.push(
      { universe_id: 1, chart_category: "a", genre_l1: "Action", current_player_count: 30, scraped_at: "2026-01-01T00:00:00Z" },
      { universe_id: 1, chart_category: "a", genre_l1: "Action", current_player_count: 30, scraped_at: "2026-01-01T01:00:00Z" },
    );

    const result = await getGenreConcentrationTrend(
      "2026-01-01T00:00:00Z",
      "2026-01-02T00:00:00Z",
    );

    expect(result.map(({ hhi, game_count }) => ({ hhi, game_count }))).toEqual([
      { hhi: 10_000, game_count: 1 },
      { hhi: 10_000, game_count: 1 },
    ]);
  });
});
