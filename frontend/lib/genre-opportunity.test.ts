import { describe, expect, it } from "vitest";
import { aggregateGenreOpportunityMatrix } from "./queries";
import { CHART_CATEGORIES, type ChartCategory, type GameStatRow } from "./types";

const currentAt = "2026-01-02T00:00:00.000Z";
const baselineAt = "2026-01-01T00:00:00.000Z";
const currentSnapshots = snapshotTimes(currentAt);
const baselineSnapshots = snapshotTimes(baselineAt);
const noSnapshots = snapshotTimes(null);

function snapshotTimes(timestamp: string | null): Record<ChartCategory, string | null> {
  return Object.fromEntries(CHART_CATEGORIES.map((category) => [category, timestamp])) as Record<
    ChartCategory,
    string | null
  >;
}

function row(
  universe_id: number,
  current_player_count: number,
  genre_l1: string | null = "Action",
  chart_category = "top-trending",
  scraped_at = currentAt,
): GameStatRow {
  return {
    universe_id,
    current_player_count,
    genre_l1,
    chart_category,
    scraped_at,
    game_name: `Game ${universe_id}`,
    total_upvotes: 0,
    total_downvotes: 0,
    content_maturity: null,
  };
}

describe("aggregateGenreOpportunityMatrix", () => {
  it("uses a single canonical row per universe across categories", () => {
    const result = aggregateGenreOpportunityMatrix(
      [
        row(1, 100, "Action", "top-trending"),
        row(1, 120, "Simulation", "top-playing-now"),
        row(2, 50, "Action", "up-and-coming"),
        row(2, 50, "Strategy", "top-trending"),
      ],
      null,
      currentSnapshots,
      noSnapshots,
    );

    expect(result.genres).toEqual([
      expect.objectContaining({ genre: "Simulation", game_count: 1, total_players: 120 }),
      expect.objectContaining({ genre: "Strategy", game_count: 1, total_players: 50 }),
    ]);
  });

  it("uses one shared category priority to break equal-player ties", () => {
    const result = aggregateGenreOpportunityMatrix(
      [
        row(1, 100, "Simulation", "top-playing-now"),
        row(1, 100, "Action", "top-trending"),
      ],
      null,
      currentSnapshots,
      noSnapshots,
    );

    expect(result.genres).toEqual([
      expect.objectContaining({ genre: "Action", game_count: 1, total_players: 100 }),
    ]);
  });

  it("calculates relative growth against paired tracked-market growth", () => {
    const baseline = [
      ...Array.from({ length: 5 }, (_, i) => row(i + 1, 100, "Action", "top-trending", baselineAt)),
      ...Array.from({ length: 5 }, (_, i) => row(i + 6, 100, "Other", "top-trending", baselineAt)),
    ];
    const current = [
      ...Array.from({ length: 5 }, (_, i) => row(i + 1, 120, "Action")),
      ...Array.from({ length: 5 }, (_, i) => row(i + 6, 110, "Other")),
    ];

    const result = aggregateGenreOpportunityMatrix(current, baseline, currentSnapshots, baselineSnapshots);

    expect(result.genres.find((genre) => genre.genre === "Action")).toMatchObject({
      paired_game_count: 5,
      relative_growth_pp: 5,
      growth_status: "available",
    });
  });

  it("keeps zero-player games in the count and median", () => {
    const baseline = Array.from({ length: 5 }, (_, i) =>
      row(i + 1, 10, "Action", "top-trending", baselineAt),
    );
    const current = [row(1, 0), row(2, 0), row(3, 0), row(4, 10), row(5, 20)];

    const result = aggregateGenreOpportunityMatrix(current, baseline, currentSnapshots, baselineSnapshots);

    expect(result.genres[0]).toMatchObject({
      game_count: 5,
      total_players: 30,
      median_players: 0,
    });
  });

  it("uses the midpoint for even medians and maps blank genres to Uncategorized", () => {
    const result = aggregateGenreOpportunityMatrix(
      [row(1, 0, " "), row(2, 10, null)],
      null,
      currentSnapshots,
      noSnapshots,
    );

    expect(result.genres).toEqual([
      expect.objectContaining({
        genre: "Uncategorized",
        game_count: 2,
        total_players: 10,
        median_players: 5,
      }),
    ]);
  });

  it("withholds growth for fewer than five paired games", () => {
    const baseline = Array.from({ length: 4 }, (_, i) =>
      row(i + 1, 10, "Action", "top-trending", baselineAt),
    );
    const current = Array.from({ length: 4 }, (_, i) => row(i + 1, 20));

    const result = aggregateGenreOpportunityMatrix(current, baseline, currentSnapshots, baselineSnapshots);

    expect(result.genres[0]).toMatchObject({
      relative_growth_pp: null,
      growth_status: "small-sample",
    });
  });

  it("withholds growth when the market or genre baseline is zero", () => {
    const baseline = [
      ...Array.from({ length: 5 }, (_, i) => row(i + 1, 0, "Action", "top-trending", baselineAt)),
      ...Array.from({ length: 5 }, (_, i) => row(i + 6, 10, "Other", "top-trending", baselineAt)),
    ];
    const current = [
      ...Array.from({ length: 5 }, (_, i) => row(i + 1, 10, "Action")),
      ...Array.from({ length: 5 }, (_, i) => row(i + 6, 10, "Other")),
    ];

    const result = aggregateGenreOpportunityMatrix(current, baseline, currentSnapshots, baselineSnapshots);

    expect(result.genres.find((genre) => genre.genre === "Action")).toMatchObject({
      relative_growth_pp: null,
      growth_status: "zero-genre-baseline",
    });

    const allZeroBaseline = baseline.map((game) => ({ ...game, current_player_count: 0 }));
    const zeroMarket = aggregateGenreOpportunityMatrix(current, allZeroBaseline, currentSnapshots, baselineSnapshots);
    expect(zeroMarket.genres[0]).toMatchObject({
      relative_growth_pp: null,
      growth_status: "zero-market-baseline",
    });
  });

  it("marks growth unavailable when there is no baseline or no elapsed interval", () => {
    const games = Array.from({ length: 5 }, (_, i) => row(i + 1, 10));

    expect(aggregateGenreOpportunityMatrix(games, null, currentSnapshots, noSnapshots).genres[0]).toMatchObject({
      relative_growth_pp: null,
      growth_status: "no-baseline",
    });
    expect(
      aggregateGenreOpportunityMatrix(games, games, currentSnapshots, currentSnapshots).genres[0],
    ).toMatchObject({
      relative_growth_pp: null,
      growth_status: "no-interval",
    });
  });

  it("keeps category-local endpoint times when snapshots are asynchronous", () => {
    const currentByCategory = {
      ...currentSnapshots,
      "top-playing-now": "2026-01-02T00:00:02.000Z",
    };
    const baselineByCategory = {
      ...baselineSnapshots,
      "top-earning": "2026-01-01T00:00:01.500Z",
    };
    const baseline = [
      ...Array.from({ length: 5 }, (_, i) => row(i + 1, 100, "Action", "top-trending", baselineAt)),
      ...Array.from({ length: 5 }, (_, i) => row(i + 6, 100, "Other", "top-trending", baselineAt)),
    ];
    const current = [
      ...Array.from({ length: 5 }, (_, i) => row(i + 1, 120, "Action")),
      ...Array.from({ length: 5 }, (_, i) => row(i + 6, 110, "Other")),
    ];

    const result = aggregateGenreOpportunityMatrix(
      current,
      baseline,
      currentByCategory,
      baselineByCategory,
    );

    expect(result.current_by_category).toEqual(currentByCategory);
    expect(result.baseline_by_category).toEqual(baselineByCategory);
    expect(result.genres.find((genre) => genre.genre === "Action")).toMatchObject({
      paired_game_count: 5,
      relative_growth_pp: 5,
      growth_status: "available",
    });
  });
});
