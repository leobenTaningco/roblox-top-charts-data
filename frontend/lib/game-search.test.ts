import { describe, expect, it } from "vitest";
import {
  gameSearchHref,
  normalizeGameSearchQuery,
  rankGameSearchResults,
} from "./game-search";

const rows = [
  {
    universe_id: 1,
    game_name: "Blox Adventure",
    current_player_count: 100,
    scraped_at: "2026-12-25T10:00:00Z",
  },
  {
    universe_id: 1,
    game_name: "Blox Adventure",
    current_player_count: 150,
    scraped_at: "2026-12-25T11:00:00Z",
  },
  {
    universe_id: 2,
    game_name: "The Blox Zone",
    current_player_count: 300,
    scraped_at: "2026-12-25T11:00:00Z",
  },
  {
    universe_id: 3,
    game_name: "Other Game",
    current_player_count: 500,
    scraped_at: "2026-12-25T11:00:00Z",
  },
];

describe("game search", () => {
  it("normalizes whitespace and constrains query length", () => {
    expect(normalizeGameSearchQuery("  Blox  ")).toBe("Blox");
    expect(normalizeGameSearchQuery("a".repeat(100))).toHaveLength(80);
  });

  it("matches case-insensitively and ranks name prefixes first", () => {
    expect(rankGameSearchResults(rows, "bLoX").map((game) => game.universe_id)).toEqual([
      1, 2,
    ]);
  });

  it("deduplicates by universe id and keeps its newest snapshot", () => {
    expect(rankGameSearchResults(rows, "blox")).toEqual([
      rows[1],
      rows[2],
    ]);
  });

  it("returns no results for empty or unmatched queries", () => {
    expect(rankGameSearchResults(rows, "")).toEqual([]);
    expect(rankGameSearchResults(rows, "missing")).toEqual([]);
  });

  it("builds the game detail route used when a result is selected", () => {
    expect(gameSearchHref(12345)).toBe("/games/12345");
  });
});
