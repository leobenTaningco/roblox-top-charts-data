import type { GenreTrendPoint } from "./queries";

const HEATMAP_LOW = [35, 40, 42];
const HEATMAP_HIGH = [227, 178, 92];

export interface GenreHeatmapRow {
  t: number;
  timestamp: string;
  values: Map<string, number>;     // genre → total_players aggregated
  gameNames: Map<string, Set<string>>;  // genre → set of game names contributing
}

export function buildGenreHeatmapRows(points: GenreTrendPoint[]): GenreHeatmapRow[] {
  const rowsByTimestamp = new Map<number, GenreHeatmapRow>();
  for (const point of points) {
    const t = Date.parse(point.scraped_at);
    let row = rowsByTimestamp.get(t);
    if (!row) {
      row = { t, timestamp: new Date(t).toISOString(), values: new Map(), gameNames: new Map() };
      rowsByTimestamp.set(t, row);
    }

    const genre = point.genre_l1 || "Uncategorized";
    const players = point.total_players;
    row.values.set(genre, (row.values.get(genre) ?? 0) + players);

    // Track game names per genre; each point represents a deduplicated game observation
    const gameSet = row.gameNames.get(genre) ?? new Set();
    // We don't have individual game names from GenreTrendPoint, so we mark the count
    // The tooltip will show the total players and observation count instead
    row.gameNames.set(genre, gameSet);
  }
  return [...rowsByTimestamp.values()].sort((a, b) => a.t - b.t);
}

export function getHeatmapCellWidth(timestampCount: number): number {
  if (timestampCount <= 4) return 96;
  if (timestampCount <= 12) return 48;
  if (timestampCount <= 32) return 32;
  if (timestampCount <= 80) return 18;
  return 16;
}

export function getHeatmapTickIndexes(
  timestampCount: number,
  tickLimit: number,
): Set<number> {
  if (timestampCount <= tickLimit) {
    return new Set(Array.from({ length: timestampCount }, (_, index) => index));
  }
  if (tickLimit <= 1) return new Set([0]);
  return new Set(
    Array.from({ length: tickLimit }, (_, index) =>
      Math.round((index * (timestampCount - 1)) / (tickLimit - 1)),
    ),
  );
}

export function getHeatmapCellColor(value: number, max: number): string {
  const intensity = max > 0 ? Math.max(0, Math.min(value / max, 1)) : 0;
  const rgb = HEATMAP_LOW.map((channel, index) =>
    Math.round(channel + (HEATMAP_HIGH[index] - channel) * intensity),
  );
  return `rgb(${rgb.join(", ")})`;
}
