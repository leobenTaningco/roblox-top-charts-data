import { beforeEach, describe, expect, it, vi } from "vitest";
import { getGenreAggregations } from "./queries";

/**
 * Tests for getGenreAggregations (lib/queries.ts) with hypothetical data.
 *
 * Failure shapes under test:
 *  1. One category's latest snapshot rows fail while the rest succeed (a partial
 *     day) — the remaining genres must still aggregate, and the function must
 *     not throw.
 *  2. Every category fails — returns an empty list, never throws.
 *
 * Rows are latest-snapshot rows per universe, mirroring the game_stats shape
 * (see lib/types.ts GameStatRow).
 */

type Row = {
  universe_id: number;
  chart_category: string;
  game_name: string;
  current_player_count: number;
  total_upvotes: number;
  total_downvotes: number;
  content_maturity: string | null;
  genre_l1: string | null;
  scraped_at: string;
};

const TS = "2026-12-23T03:00:00.000Z";

function row(overrides: Partial<Row>): Row {
  return {
    universe_id: 1,
    chart_category: "top-trending",
    game_name: "Game",
    current_player_count: 100,
    total_upvotes: 500,
    total_downvotes: 50,
    content_maturity: "minimal",
    genre_l1: "Simulation",
    scraped_at: TS,
    ...overrides,
  };
}

/** The snapshot timestamps per category that getLatestSnapshots reports. */
let categories: { chart_category: string; scraped_at: string }[];
/** Latest rows per category, for the per-category snapshot reads. */
let rowsByCategory: Record<string, Row[]>;
/** Categories whose per-category row read fails (simulates a partial day). */
let failCategories: Set<string>;

// Captures (chart_category, scraped_at) from the two .eq() calls of the
// per-category read so the mock can route by category.
let latestSnapshotForCategory: string | null = null;

const mockFrom = vi.fn();

vi.mock("./supabase", () => ({ supabase: { from: (...args: unknown[]) => mockFrom(...args) } }));

function setup(opts: {
  categories: { chart_category: string; scraped_at: string }[];
  rowsByCategory: Record<string, Row[]>;
  failCategories?: Set<string>;
}) {
  categories = opts.categories;
  rowsByCategory = opts.rowsByCategory;
  failCategories = opts.failCategories ?? new Set<string>();
  latestSnapshotForCategory = null;

  mockFrom.mockImplementation((table: string) => {
    if (table !== "game_stats") {
      // getLatestSnapshots also reads game_stats; game_enrichment isn't used here.
      return { select: () => ({ order: () => ({ limit: async () => ({ data: [], error: null }) }) }) };
    }
    return {
      select(columns?: string) {
        if (columns?.includes("chart_category, scraped_at")) {
          // getLatestSnapshots
          return {
            order() {
              return {
                limit() {
                  return Promise.resolve({ data: categories, error: null });
                },
              };
            },
          };
        }
        // fetchSnapshotRows
        let chartCategory: string | null = null;
        const chain = {
          eq(column: string, value: string) {
            if (column === "chart_category") chartCategory = value;
            return chain;
          },
          then(onFulfilled: (r: { data: Row[] | null; error: Error | null }) => unknown, onRejected?: (e: unknown) => unknown) {
            if (chartCategory === null || failCategories.has(chartCategory)) {
              return Promise.resolve({ data: null, error: new Error(`simulated failure: ${chartCategory}`) }).then(onFulfilled, onRejected);
            }
            return Promise.resolve({ data: rowsByCategory[chartCategory] ?? [], error: null }).then(onFulfilled, onRejected);
          },
        };
        return chain;
      },
    };
  });
}

describe("getGenreAggregations — hypothetical data", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("aggregates players and like ratio per genre from latest snapshots", async () => {
    setup({
      categories: [
        { chart_category: "top-trending", scraped_at: TS },
        { chart_category: "top-earning", scraped_at: TS },
      ],
      rowsByCategory: {
        "top-trending": [
          row({ universe_id: 10, genre_l1: "Simulation", current_player_count: 1000, total_upvotes: 800, total_downvotes: 200 }),
          row({ universe_id: 11, genre_l1: "RPG", current_player_count: 2000, total_upvotes: 300, total_downvotes: 100 }),
        ],
        "top-earning": [
          row({ universe_id: 12, genre_l1: "Simulation", current_player_count: 500, total_upvotes: 100, total_downvotes: 0 }),
        ],
      },
    });

    const genres = await getGenreAggregations();
    const sim = genres.find((g) => g.genre_l1 === "Simulation");
    expect(sim?.total_players).toBe(1500); // 1000 + 500
    expect(sim?.game_count).toBe(2);
    const rpg = genres.find((g) => g.genre_l1 === "RPG");
    expect(rpg?.total_players).toBe(2000);
    expect(rpg?.avg_like_ratio).toBe(75); // 300 / (300 + 100) = 75%
  });

  it("treats null/empty genre_l1 as 'Uncategorized' without dropping games", async () => {
    setup({
      categories: [{ chart_category: "top-trending", scraped_at: TS }],
      rowsByCategory: {
        "top-trending": [
          row({ universe_id: 1, genre_l1: null, current_player_count: 100 }),
          row({ universe_id: 2, genre_l1: "", current_player_count: 200 }),
          row({ universe_id: 3, genre_l1: "RPG", current_player_count: 300 }),
        ],
      },
    });

    const genres = await getGenreAggregations();
    expect(genres.find((g) => g.genre_l1 === "Uncategorized")?.total_players).toBe(300);
    expect(genres.find((g) => g.genre_l1 === "RPG")?.total_players).toBe(300);
    expect(genres.reduce((n, g) => n + g.game_count, 0)).toBe(3); // nothing dropped
  });

  it("returns avg_like_ratio null when a genre has no votes (renders '—')", async () => {
    setup({
      categories: [{ chart_category: "top-trending", scraped_at: TS }],
      rowsByCategory: {
        "top-trending": [
          row({ universe_id: 1, genre_l1: "Shooter", current_player_count: 500, total_upvotes: 0, total_downvotes: 0 }),
        ],
      },
    });

    const genres = await getGenreAggregations();
    expect(genres[0].avg_like_ratio).toBeNull();
    expect(genres[0].total_players).toBe(500);
  });

  it("deduplicates games appearing in multiple categories so they count once", async () => {
    setup({
      categories: [
        { chart_category: "top-trending", scraped_at: TS },
        { chart_category: "top-earning", scraped_at: TS },
      ],
      rowsByCategory: {
        "top-trending": [row({ universe_id: 42, chart_category: "top-trending", current_player_count: 900 })],
        "top-earning": [row({ universe_id: 42, chart_category: "top-earning", current_player_count: 900 })],
      },
    });

    const genres = await getGenreAggregations();
    const sim = genres.find((g) => g.genre_l1 === "Simulation");
    expect(sim?.game_count).toBe(1);
    expect(sim?.total_players).toBe(900);
  });

  it("keeps the healthy categories' genres when one category fails (partial day)", async () => {
    setup({
      categories: [
        { chart_category: "top-trending", scraped_at: TS },
        { chart_category: "top-earning", scraped_at: TS },
        { chart_category: "up-and-coming", scraped_at: TS },
      ],
      rowsByCategory: {
        "top-trending": [
          row({ universe_id: 1, chart_category: "top-trending", genre_l1: "Simulation", current_player_count: 1000 }),
        ],
        "up-and-coming": [
          row({ universe_id: 3, chart_category: "up-and-coming", genre_l1: "RPG", current_player_count: 3000 }),
        ],
        "top-earning": [row({ universe_id: 2, chart_category: "top-earning", genre_l1: "Shooter", current_player_count: 99999 })],
      },
      failCategories: new Set(["top-earning"]),
    });

    const genres = await getGenreAggregations();
    // The failed category's huge shooter must NOT appear...
    expect(genres.find((g) => g.genre_l1 === "Shooter")).toBeUndefined();
    // ...but the healthy categories' games must all be present.
    expect(genres.find((g) => g.genre_l1 === "Simulation")?.total_players).toBe(1000);
    expect(genres.find((g) => g.genre_l1 === "RPG")?.total_players).toBe(3000);
  });

  it("returns an empty list (not a throw) when every category fails", async () => {
    setup({
      categories: [
        { chart_category: "top-trending", scraped_at: TS },
        { chart_category: "top-earning", scraped_at: TS },
      ],
      rowsByCategory: {
        "top-trending": [row({ universe_id: 1 })],
        "top-earning": [row({ universe_id: 2 })],
      },
      failCategories: new Set(["top-trending", "top-earning"]),
    });

    const genres = await getGenreAggregations();
    expect(genres).toEqual([]);
  });
});