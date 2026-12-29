import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  dedupeHistoryRows,
  getCategorySnapshot,
  getGameGrowth,
  getGenreRankingComparison,
  getLatestSnapshots,
  resolveHistoryRange,
} from "./queries";
import { DEFAULT_HISTORY_RANGE, HISTORY_RANGES, type GameStatRow } from "./types";

/**
 * Regression tests for data-trust fixes from the dashboard-redesign audit:
 *
 *  - getLatestSnapshots counts row_count per category (never across
 *    categories sharing a timestamp).
 *  - DEFAULT_HISTORY_RANGE is the confirmed 7-day default ("1w"), with
 *    spec-standard labels, and resolveHistoryRange falls back to that span.
 *  - getCategorySnapshot keeps entrant deltas undefined-free (null delta +
 *    entered flag) and lists exits from the previous snapshot.
 *  - getGenreRankingComparison exposes the category-local baseline each
 *    category actually contributed (previousByCategory), because categories
 *    scrape at different times and a single previousAt hides that.
 *  - dedupeHistoryRows collapses only exact duplicate observations (same
 *    game, instant, and count) and preserves everything else.
 *  - GameGrowth exposes the endpoint timestamps its delta is measured
 *    between (first_scraped_at / last_scraped_at).
 */

const mockState = vi.hoisted(() => ({
  // Holds both full GameStatRow fixtures and partial timestamp listings.
  gameRows: [] as any[],
  enrichmentRows: [] as Array<Record<string, unknown>>,
}));

vi.mock("./supabase", () => ({
  supabase: {
    from(table: string) {
      const state = {
        cols: "",
        filters: [] as Array<[string, string, unknown]>,
        inIds: null as number[] | null,
      };
      const builder: Record<string, (...args: any[]) => any> = {};
      builder.select = (cols: string) => {
        state.cols = cols;
        return builder;
      };
      builder.eq = (col: string, val: unknown) => {
        state.filters.push(["eq", col, val]);
        return builder;
      };
      builder.gte = (col: string, val: unknown) => {
        state.filters.push(["gte", col, val]);
        return builder;
      };
      builder.lt = (col: string, val: unknown) => {
        state.filters.push(["lt", col, val]);
        return builder;
      };
      builder.lte = (col: string, val: unknown) => {
        state.filters.push(["lte", col, val]);
        return builder;
      };
      builder.order = () => builder;
      builder.limit = () => builder;
      builder.range = () => builder;
      builder.in = (_col: string, ids: number[]) => {
        state.inIds = ids;
        return builder;
      };
      // Postgrest builders are thenable: awaiting the chain resolves one query.
      builder.then = (resolve: (v: unknown) => void, reject: (e: unknown) => void) => {
        try {
          resolve({ data: computeRows(table, state), error: null });
        } catch (error) {
          reject(error);
        }
      };
      return builder;
    },
  },
}));

/** Resolve a mocked query from the seeded rows, routed by its shape. */
function computeRows(
  table: string,
  state: { cols: string; filters: Array<[string, string, unknown]>; inIds: number[] | null },
): Array<Record<string, unknown>> {
  if (table === "game_enrichment") {
    return mockState.enrichmentRows.filter(
      (r) => !state.inIds || state.inIds.includes(r.universe_id as number),
    );
  }
  const filter = (op: string, col: string) =>
    state.filters.find(([o, c]) => o === op && c === col)?.[2];

  // "scraped_at"-only selects are timestamp lookups: with a cutoff (lte) the
  // caller wants the single latest timestamp at/before it; without, all
  // distinct timestamps for the category (getCategorySnapshot).
  if (state.cols === "scraped_at") {
    const category = filter("eq", "chart_category");
    const cutoff = filter("lte", "scraped_at") as string | undefined;
    const cutoffMs = cutoff ? Date.parse(cutoff) : null;
    const times = [
      ...new Set(
        mockState.gameRows
          .filter((r) => r.chart_category === category)
          .map((r) => r.scraped_at as string),
      ),
    ]
      .filter((t) => cutoffMs === null || Date.parse(t) <= cutoffMs)
      .sort()
      .reverse();
    return cutoff ? (times.length ? [{ scraped_at: times[0] }] : []) : times.map((t) => ({ scraped_at: t }));
  }

  // Snapshot rows: exact category + timestamp fetch.
  if (filter("eq", "scraped_at") !== undefined) {
    return mockState.gameRows.filter(
      (r) =>
        r.chart_category === filter("eq", "chart_category") &&
        r.scraped_at === filter("eq", "scraped_at"),
    );
  }

  // Everything else (latest-snapshot listing, growth windows) reads rows in a
  // window; newest first mirrors the real query's ordering.
  const gte = filter("gte", "scraped_at") as string | undefined;
  const lt = filter("lt", "scraped_at") as string | undefined;
  return mockState.gameRows
    .filter((r) => (!gte || (r.scraped_at as string) >= gte) && (!lt || (r.scraped_at as string) < lt))
    .sort((a, b) => (b.scraped_at as string).localeCompare(a.scraped_at as string));
}

function row(
  overrides: Partial<GameStatRow> & { universe_id: number; scraped_at: string },
): GameStatRow {
  return {
    chart_category: "top-trending",
    game_name: `Game ${overrides.universe_id}`,
    current_player_count: 10,
    total_upvotes: 0,
    total_downvotes: 0,
    content_maturity: null,
    genre_l1: "Action",
    ...overrides,
  };
}

describe("audit regression: getLatestSnapshots", () => {
  beforeEach(() => {
    mockState.gameRows = [];
    mockState.enrichmentRows = [];
  });

  it("counts row_count per category, not across categories sharing a timestamp", async () => {
    mockState.gameRows.push(
      { chart_category: "top-trending", scraped_at: "2026-01-02T00:00:00Z" },
      { chart_category: "top-trending", scraped_at: "2026-01-02T00:00:00Z" },
      { chart_category: "top-playing-now", scraped_at: "2026-01-02T00:00:00Z" },
      { chart_category: "top-playing-now", scraped_at: "2026-01-02T00:00:00Z" },
      { chart_category: "top-playing-now", scraped_at: "2026-01-02T00:00:00Z" },
      { chart_category: "top-playing-now", scraped_at: "2026-01-02T00:00:00Z" },
      { chart_category: "top-earning", scraped_at: "2026-01-01T22:00:00Z" },
      { chart_category: "top-earning", scraped_at: "2026-01-01T22:00:00Z" },
      { chart_category: "top-earning", scraped_at: "2026-01-01T20:00:00Z" },
    );

    const snapshots = await getLatestSnapshots();

    expect(snapshots["top-trending"]).toEqual({
      scraped_at: "2026-01-02T00:00:00Z",
      row_count: 2,
    });
    expect(snapshots["top-playing-now"]).toEqual({
      scraped_at: "2026-01-02T00:00:00Z",
      row_count: 4,
    });
    expect(snapshots["top-earning"]).toEqual({
      scraped_at: "2026-01-01T22:00:00Z",
      row_count: 2,
    });
  });

  it("never counts a category's older snapshots toward its latest", async () => {
    mockState.gameRows.push(
      { chart_category: "top-trending", scraped_at: "2026-01-02T00:00:00Z" },
      { chart_category: "top-trending", scraped_at: "2026-01-01T22:00:00Z" },
      { chart_category: "top-trending", scraped_at: "2026-01-01T22:00:00Z" },
    );

    const snapshots = await getLatestSnapshots();

    expect(snapshots["top-trending"].row_count).toBe(1);
  });
});

describe("audit regression: DEFAULT_HISTORY_RANGE and resolveHistoryRange", () => {
  it("defaults to the confirmed 7-day range", () => {
    expect(DEFAULT_HISTORY_RANGE).toBe("1w");
    expect(HISTORY_RANGES.find((r) => r.key === DEFAULT_HISTORY_RANGE)?.hours).toBe(168);
  });

  it("uses spec-standard range labels", () => {
    expect(HISTORY_RANGES.map((r) => r.label)).toEqual([
      "3 hours",
      "Daily",
      "3 days",
      "Weekly",
      "Monthly",
    ]);
  });

  it("uses the exact requested rolling window for every supported range", () => {
    const now = new Date("2026-12-29T12:34:56.789Z");
    vi.useFakeTimers();
    vi.setSystemTime(now);
    try {
      for (const { key, hours } of HISTORY_RANGES) {
        const range = resolveHistoryRange(key);
        expect(range.toUtc).toBe(now.toISOString());
        expect(Date.parse(range.toUtc) - Date.parse(range.fromUtc)).toBe(
          hours * 3_600_000,
        );
      }
    } finally {
      vi.useRealTimers();
    }
  });

  it("falls back to the default range's span for unknown keys", () => {
    const range = resolveHistoryRange("nonsense");
    const fallback = HISTORY_RANGES.find((r) => r.key === DEFAULT_HISTORY_RANGE)!.hours;
    const spanMs = Date.parse(range.toUtc) - Date.parse(range.fromUtc);
    expect(spanMs).toBe(fallback * 3_600_000);
  });
});

describe("audit regression: getCategorySnapshot entrant/exit semantics", () => {
  beforeEach(() => {
    mockState.gameRows = [];
    mockState.enrichmentRows = [];
  });

  it("gives entrants no delta (null, entered=true) and lists exits from the previous snapshot", async () => {
    const currentT = "2026-01-02T00:00:00Z";
    const previousT = "2026-01-01T22:00:00Z";
    mockState.gameRows.push(
      row({ universe_id: 3, chart_category: "top-trending", current_player_count: 120, scraped_at: currentT }),
      row({ universe_id: 1, chart_category: "top-trending", current_player_count: 100, scraped_at: currentT }),
      row({ universe_id: 1, chart_category: "top-trending", current_player_count: 90, scraped_at: previousT }),
      row({ universe_id: 2, chart_category: "top-trending", current_player_count: 50, scraped_at: previousT }),
    );

    const snapshot = await getCategorySnapshot("top-trending");

    expect(snapshot.currentAt).toBe(currentT);
    expect(snapshot.previousAt).toBe(previousT);
    // Positions by player count; entrant ranked above the returning game.
    expect(snapshot.games.map((g) => [g.universe_id, g.position])).toEqual([
      [3, 1],
      [1, 2],
    ]);
    // Entrant: no fabricated zero-baseline delta.
    const entrant = snapshot.games.find((g) => g.universe_id === 3)!;
    expect(entrant.entered).toBe(true);
    expect(entrant.player_delta).toBeNull();
    // Returning game: delta vs its own previous row.
    const returning = snapshot.games.find((g) => g.universe_id === 1)!;
    expect(returning.entered).toBe(false);
    expect(returning.player_delta).toBe(10);
    // Exit: present before, absent now, with its last observed count.
    expect(snapshot.exited).toEqual([
      { universe_id: 2, game_name: "Game 2", genre_l1: "Action", last_player_count: 50 },
    ]);
  });
});

describe("audit regression: getGenreRankingComparison previousByCategory", () => {
  beforeEach(() => {
    mockState.gameRows = [];
    mockState.enrichmentRows = [];
  });

  it("discloses the baseline timestamp each category actually contributed", async () => {
    const currentT = "2026-01-08T00:00:00Z";
    const cutoff = "2026-01-01T00:00:00Z"; // currentT - 7 days
    // top-trending scraped exactly at the cutoff; top-playing-now's most
    // recent eligible snapshot is older. A same-week snapshot (Jan 7) must
    // not be picked for either.
    const trendingBaseline = cutoff;
    const playingBaseline = "2025-12-30T00:00:00Z";

    mockState.gameRows.push(
      row({ universe_id: 1, chart_category: "top-trending", current_player_count: 100, scraped_at: currentT }),
      row({ universe_id: 2, chart_category: "top-trending", current_player_count: 50, scraped_at: currentT }),
      row({ universe_id: 1, chart_category: "top-playing-now", current_player_count: 80, scraped_at: currentT }),
      row({ universe_id: 2, chart_category: "top-playing-now", current_player_count: 40, scraped_at: currentT }),
      row({ universe_id: 1, chart_category: "top-playing-now", current_player_count: 75, scraped_at: "2026-01-07T00:00:00Z" }),
      row({ universe_id: 1, chart_category: "top-trending", current_player_count: 60, scraped_at: trendingBaseline }),
      row({ universe_id: 2, chart_category: "top-trending", current_player_count: 30, scraped_at: trendingBaseline }),
      row({ universe_id: 1, chart_category: "top-playing-now", current_player_count: 70, scraped_at: playingBaseline }),
      row({ universe_id: 2, chart_category: "top-playing-now", current_player_count: 35, scraped_at: playingBaseline }),
    );

    const comparison = await getGenreRankingComparison();

    expect(comparison).not.toBeNull();
    expect(comparison!.currentAt).toBe(currentT);
    // Overall previousAt is the newest category baseline...
    expect(comparison!.previousAt).toBe(trendingBaseline);
    // ...but each category's own (different) baseline stays visible.
    expect(comparison!.previousByCategory).toEqual({
      "top-trending": trendingBaseline,
      "top-playing-now": playingBaseline,
    });
    // Rankings still aggregate across categories, one row per game.
    expect(comparison!.genres.current).toEqual([
      expect.objectContaining({ genre_l1: "Action", total_players: 150, game_count: 2, rank: 1 }),
    ]);
    expect(comparison!.genres.previous).toEqual([
      expect.objectContaining({ genre_l1: "Action", total_players: 90, game_count: 2, rank: 1 }),
    ]);
  });

  it("records null for a category with no snapshot at/before the cutoff", async () => {
    const currentT = "2026-01-08T00:00:00Z";
    mockState.gameRows.push(
      row({ universe_id: 1, chart_category: "top-trending", current_player_count: 100, scraped_at: currentT }),
    );

    const comparison = await getGenreRankingComparison();

    expect(comparison).not.toBeNull();
    expect(comparison!.previousAt).toBeNull();
    expect(comparison!.previousByCategory).toEqual({ "top-trending": null });
    expect(comparison!.genres.previous).toEqual([]);
  });
});

describe("audit regression: dedupeHistoryRows", () => {
  it("collapses exact duplicates: same game, instant, and count across categories", () => {
    const rows = [
      row({ universe_id: 1, chart_category: "top-trending", scraped_at: "2026-01-01T00:00:00Z", current_player_count: 100 }),
      row({ universe_id: 1, chart_category: "top-playing-now", scraped_at: "2026-01-01T00:00:00Z", current_player_count: 100 }),
    ];

    const deduped = dedupeHistoryRows(rows);
    expect(deduped).toHaveLength(1);
    expect(deduped[0].chart_category).toBe("top-trending");
  });

  it("preserves rows at different timestamps within the same minute", () => {
    const rows = [
      row({ universe_id: 1, chart_category: "top-trending", scraped_at: "2026-01-01T00:00:00Z", current_player_count: 100 }),
      row({ universe_id: 1, chart_category: "top-playing-now", scraped_at: "2026-01-01T00:00:30Z", current_player_count: 100 }),
    ];

    const deduped = dedupeHistoryRows(rows);
    expect(deduped).toHaveLength(2);
    expect(deduped.map((r) => r.scraped_at)).toEqual([
      "2026-01-01T00:00:00Z",
      "2026-01-01T00:00:30Z",
    ]);
  });

  it("preserves same-instant rows with conflicting player counts", () => {
    const rows = [
      row({ universe_id: 1, chart_category: "top-playing-now", scraped_at: "2026-01-01T00:00:00Z", current_player_count: 120 }),
      row({ universe_id: 1, chart_category: "top-trending", scraped_at: "2026-01-01T00:00:00Z", current_player_count: 100 }),
    ];

    const deduped = dedupeHistoryRows(rows);
    expect(deduped).toHaveLength(2);
    expect(deduped.map((r) => r.current_player_count).sort((a, b) => a - b)).toEqual([100, 120]);
  });

  it("keeps distinct observations: different games and different instants", () => {
    const rows = [
      row({ universe_id: 1, scraped_at: "2026-01-01T00:00:00Z" }),
      row({ universe_id: 2, scraped_at: "2026-01-01T00:00:00Z" }),
      row({ universe_id: 1, scraped_at: "2026-01-01T00:01:00Z" }),
      row({ universe_id: 1, scraped_at: "2026-01-01T02:00:00Z" }),
    ];

    expect(dedupeHistoryRows(rows)).toHaveLength(4);
  });
});

describe("audit regression: getGameGrowth endpoint timestamps", () => {
  beforeEach(() => {
    mockState.gameRows = [];
    mockState.enrichmentRows = [];
  });

  it("exposes the timestamps its delta is measured between", async () => {
    mockState.gameRows.push(
      row({ universe_id: 1, current_player_count: 10, scraped_at: "2026-01-01T00:00:00Z" }),
      row({ universe_id: 1, current_player_count: 15, scraped_at: "2026-01-02T00:00:00Z" }),
    );

    const result = await getGameGrowth("2026-01-01T00:00:00Z", "2026-01-03T00:00:00Z");

    expect(result.growers).toEqual([
      expect.objectContaining({
        universe_id: 1,
        first_players: 10,
        last_players: 15,
        player_delta: 5,
        growth_rate: 50,
        first_scraped_at: "2026-01-01T00:00:00Z",
        last_scraped_at: "2026-01-02T00:00:00Z",
      }),
    ]);
  });

  it("marks single-observation games with equal endpoint timestamps", async () => {
    mockState.gameRows.push(
      row({ universe_id: 1, current_player_count: 10, scraped_at: "2026-01-02T00:00:00Z" }),
    );

    const result = await getGameGrowth("2026-01-01T00:00:00Z", "2026-01-03T00:00:00Z");

    // Seen once: delta is 0 against itself and it joins no matched cohort.
    expect(result.growers).toEqual([]);
    expect(result.losers).toEqual([]);
    expect(result.market).toEqual({
      baseline_players: 0,
      current_players: 0,
      player_delta: 0,
      growth_rate: null,
      game_count: 0,
    });
  });
});
