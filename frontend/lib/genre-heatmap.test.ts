import { describe, expect, it } from "vitest";
import {
  buildGenreHeatmapRows,
  getHeatmapCellColor,
  getHeatmapCellWidth,
  getHeatmapTickIndexes,
} from "./genre-heatmap";

describe("buildGenreHeatmapRows", () => {
  it("keeps observed timestamps chronological and leaves absent genre samples missing", () => {
    const rows = buildGenreHeatmapRows([
      {
        scraped_at: "2026-03-01T01:00:00Z",
        genre_l1: "Action",
        total_players: 140,
        game_count: 2,
      },
      {
        scraped_at: "2026-03-01T02:00:00+01:00",
        genre_l1: "Adventure",
        total_players: 90,
        game_count: 1,
      },
      {
        scraped_at: "2026-03-01T00:00:00Z",
        genre_l1: "Action",
        total_players: 100,
        game_count: 1,
      },
    ]);

    expect(rows.map((row) => row.timestamp)).toEqual([
      "2026-03-01T00:00:00.000Z",
      "2026-03-01T01:00:00.000Z",
    ]);
    expect(rows[1].values.get("Action")).toBe(140);
    expect(rows[1].values.get("Adventure")).toBe(90);
    expect(rows[0].values.has("Adventure")).toBe(false);
  });
});

describe("genre heatmap layout", () => {
  it("keeps dense monthly scrape cells readable and horizontally scrollable", () => {
    const monthlyPassCount = 240;
    const cellWidth = getHeatmapCellWidth(monthlyPassCount);

    expect(cellWidth).toBe(16);
    expect(monthlyPassCount * cellWidth).toBe(3840);
  });

  it("uses every observed timestamp for sparse windows and samples actual indexes for dense windows", () => {
    expect([...getHeatmapTickIndexes(3, 6)]).toEqual([0, 1, 2]);
    expect([...getHeatmapTickIndexes(240, 6)]).toEqual([0, 48, 96, 143, 191, 239]);
  });

  it("maps shared player counts to one consistent low-to-high color scale", () => {
    expect(getHeatmapCellColor(0, 100)).toBe("rgb(35, 40, 42)");
    expect(getHeatmapCellColor(100, 100)).toBe("rgb(227, 178, 92)");
    expect(getHeatmapCellColor(50, 100)).toBe("rgb(131, 109, 67)");
  });
});
