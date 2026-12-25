import { beforeEach, describe, expect, it, vi } from "vitest";
import { getGameGrowth } from "./queries";

const mockState = vi.hoisted(() => ({
  rows: [] as Array<Record<string, unknown>>,
}));

vi.mock("./supabase", () => ({
  supabase: {
    from: () => ({
      select: () => ({
        gte: () => ({
          lt: () => ({
            order: () => ({
              range: () => ({ data: mockState.rows, error: null }),
            }),
          }),
        }),
      }),
    }),
  },
}));

function row(
  universe_id: number,
  chart_category: string,
  genre_l1: string | null,
  current_player_count: number,
  scraped_at: string,
) {
  return {
    universe_id,
    chart_category,
    genre_l1,
    current_player_count,
    game_name: `Game ${universe_id}`,
    scraped_at,
  };
}

describe("getGameGrowth genre vs. tracked market", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockState.rows.length = 0;
  });

  it("deduplicates each observation and compares genre growth with market growth", async () => {
    mockState.rows.push(
      row(1, "top-trending", "Action", 100, "2026-01-01T00:00:00Z"),
      row(1, "top-playing-now", "Action", 80, "2026-01-01T00:00:00Z"),
      row(2, "top-trending", "Adventure", 100, "2026-01-01T00:00:00Z"),
      row(1, "top-trending", "Action", 150, "2026-01-02T00:00:00Z"),
      row(1, "top-playing-now", "Action", 130, "2026-01-02T00:00:00Z"),
      row(2, "top-trending", "Adventure", 70, "2026-01-02T00:00:00Z"),
    );

    const result = await getGameGrowth("2026-01-01T00:00:00Z", "2026-01-03T00:00:00Z");

    expect(result.market).toEqual({
      baseline_players: 200,
      current_players: 220,
      player_delta: 20,
      growth_rate: 10,
      game_count: 2,
    });
    expect(result.byGenre).toEqual([
      {
        genre_l1: "Action",
        baseline_players: 100,
        current_players: 150,
        player_delta: 50,
        growth_rate: 50,
        market_growth_rate: 10,
        percentage_point_difference: 40,
        relative_growth_rate: 36.4,
        game_count: 1,
      },
      {
        genre_l1: "Adventure",
        baseline_players: 100,
        current_players: 70,
        player_delta: -30,
        growth_rate: -30,
        market_growth_rate: 10,
        percentage_point_difference: -40,
        relative_growth_rate: -36.4,
        game_count: 1,
      },
    ]);
  });

  it("keeps absolute change while percentage growth is unavailable at a zero baseline", async () => {
    mockState.rows.push(
      row(1, "top-trending", "Action", 0, "2026-01-01T00:00:00Z"),
      row(1, "top-trending", "Action", 20, "2026-01-02T00:00:00Z"),
    );

    const result = await getGameGrowth("2026-01-01T00:00:00Z", "2026-01-03T00:00:00Z");

    expect(result.market.growth_rate).toBeNull();
    expect(result.byGenre[0]).toMatchObject({
      baseline_players: 0,
      current_players: 20,
      player_delta: 20,
      growth_rate: null,
      market_growth_rate: null,
      percentage_point_difference: null,
      relative_growth_rate: null,
    });
  });

  it("excludes games with only one observed snapshot instead of treating them as zero", async () => {
    mockState.rows.push(
      row(1, "top-trending", "Action", 100, "2026-01-01T00:00:00Z"),
      row(1, "top-trending", "Action", 120, "2026-01-02T00:00:00Z"),
      row(2, "top-trending", "Action", 500, "2026-01-02T00:00:00Z"),
    );

    const result = await getGameGrowth("2026-01-01T00:00:00Z", "2026-01-03T00:00:00Z");

    expect(result.market).toEqual({
      baseline_players: 100,
      current_players: 120,
      player_delta: 20,
      growth_rate: 20,
      game_count: 1,
    });
    expect(result.byGenre[0].game_count).toBe(1);
    expect(result.byGenre[0].player_delta).toBe(20);
  });
});
