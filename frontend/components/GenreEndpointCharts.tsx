"use client";

import { useEffect, useMemo, useState } from "react";
import {
  CartesianGrid,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
  LabelList,
  BarChart,
  Bar,
} from "recharts";
import { resolveHistoryRange, getGenreTrend, formatRangeLabel, type GenreTrendPoint } from "@/lib/queries";
import { formatCompact, formatCount, formatGenreAxisDate, formatUtcDateTime } from "@/lib/format";
import {
  buildGenreHeatmapRows,
  getHeatmapCellColor,
  getHeatmapCellWidth,
  getHeatmapTickIndexes,
  type GenreHeatmapRow,
} from "@/lib/genre-heatmap";
import { tokens } from "@/lib/tokens";
import { ChartCategoryTick } from "@/components/ChartCategoryTick";
import { HISTORY_RANGES, type HistoryRangeKey } from "@/lib/types";

interface TrendSeries {
  key: string;
}

interface BarDatum {
  genre: string;
  totalPlayers: number;
  gameCount: number;
}

export const GENRE_RANGES = HISTORY_RANGES;
export type GenreRangeKey = HistoryRangeKey;

/**
 * Genre endpoint charts: time-series heatmap and full-genre ranking.
 * One paginated getGenreTrend read feeds both: per-pass series for every
 * observed genre and window totals for the detailed ranking.
 */
export function GenreEndpointCharts({ range }: { range: GenreRangeKey }) {
  const [points, setPoints] = useState<GenreTrendPoint[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showTrendTable, setShowTrendTable] = useState(false);
  type GenreSortKey = "genre" | "players" | "games" | "pct";
  const [genreSortKey, setGenreSortKey] = useState<GenreSortKey>("players");
  const [genreSortAsc, setGenreSortAsc] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setPoints([]);
    const { fromUtc, toUtc } = resolveHistoryRange(range);
    getGenreTrend(fromUtc, toUtc)
      .then((p) => {
        if (!cancelled) setPoints(p ?? []);
      })
      .catch((err: Error) => {
        if (!cancelled) setError(err.message ?? "Unknown error");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [range]);

  // Window totals rank every observed genre for the detailed list. Per-pass
  // values build a line series for every genre. getGenreTrend already
  // deduplicates games per pass, so no re-deduplication is needed here.
  const { series, chartData, barData } = useMemo(() => {
    if (points.length === 0) {
      return {
        series: [] as TrendSeries[],
        chartData: [] as GenreHeatmapRow[],
        barData: [] as BarDatum[],
      };
    }

    const totals = new Map<string, { players: number; games: number }>();
    for (const p of points) {
      const genre = p.genre_l1 || "Uncategorized";
      const cur = totals.get(genre) ?? { players: 0, games: 0 };
      cur.players += p.total_players;
      cur.games += p.game_count;
      totals.set(genre, cur);
    }
    const ranked: BarDatum[] = [...totals.entries()]
      .map(([genre, s]) => ({ genre, totalPlayers: s.players, gameCount: s.games }))
      .sort((a, b) => b.totalPlayers - a.totalPlayers);
    const barData = ranked;

    const allGenres = [...ranked.map((item) => item.genre)].sort((a, b) => a.localeCompare(b));
    const series: TrendSeries[] = allGenres.map((genre) => ({ key: genre }));

    const chartData = buildGenreHeatmapRows(points);
    return { series, chartData, barData };
  }, [points]);

  const sortedBarData = useMemo(() => {
    return [...barData].sort((a, b) => {
      let result = 0;
      if (genreSortKey === "genre") result = a.genre.localeCompare(b.genre);
      if (genreSortKey === "players") result = a.totalPlayers - b.totalPlayers;
      if (genreSortKey === "games") result = a.gameCount - b.gameCount;
      if (genreSortKey === "pct") {
        const totalPlayers = barData.reduce((sum, b) => sum + b.totalPlayers, 0);
        result = a.totalPlayers - b.totalPlayers;
      }
      return genreSortAsc ? result : -result;
    });
  }, [barData, genreSortKey, genreSortAsc]);

  function sortGenreTable(key: GenreSortKey) {
    if (genreSortKey === key) setGenreSortAsc((value) => !value);
    else {
      setGenreSortKey(key);
      setGenreSortAsc(key === "genre");
    }
  }

  function GenreBarTooltip({
    active,
    payload,
  }: {
    active?: boolean;
    payload?: { payload: BarDatum }[];
  }) {
    const datum = payload?.[0]?.payload;
    if (!active || !datum) return null;
    return (
      <div className="border-hairline border-rule-strong bg-ground px-2.5 py-1.5 font-mono text-data shadow">
        <div className="text-ink-soft">{datum.genre}</div>
        <div className="mt-0.5 font-semibold tabular-nums text-ink">
          {formatCount(datum.totalPlayers)}{" "}
          <span className="font-normal text-ink-faint">players · {formatCount(datum.gameCount)} observations</span>
        </div>
      </div>
    );
  }
  // Loading state
  if (loading) {
    return (
      <div className="p-6 text-data text-ink-soft">
        <p>Loading genre data…</p>
      </div>
    );
  }

  // Error state
  if (error) {
    return (
      <div className="p-6 text-data text-loss">Couldn&apos;t load genre data: {error}</div>
    );
  }

  // No data state
  if (points.length === 0) {
    return (
      <div className="p-6 text-data text-ink-soft">
        No genre data available for the {formatRangeLabel(range)} window. Try a
        wider range or check back after the next scrape pass.
      </div>
    );
  }

  const rangeLabel = formatRangeLabel(range);

  return (
    <div className="space-y-6">
      {/* 1. Multi Line Chart: Genre popularity over time */}
      <div className="border border-hairline border-rule-strong bg-paper p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-data font-semibold text-ink">Genre popularity by scrape pass</h3>
            <p className="mb-2 text-xs text-ink-faint">
              Each cell shows concurrent players for one genre at an observed scrape pass in the{" "}
              {rangeLabel.toLowerCase()} window. Blank cells mean no observation, not zero.
              Timestamps are UTC.
            </p>
          </div>
          <button
            type="button"
            aria-pressed={showTrendTable}
            onClick={() => setShowTrendTable((value) => !value)}
            className="shrink-0 border-hairline border-transparent px-2 py-1 text-data font-semibold text-ink-faint hover:text-accent"
          >
            {showTrendTable ? "Show chart" : "Show table"}
          </button>
        </div>
        {series.length === 0 || chartData.length === 0 ? (
          <p className="p-6 text-ink-faint">
            No trend data available for the {rangeLabel} window.
          </p>
        ) : showTrendTable ? (
          <TrendTableView chartData={chartData} series={series} />
        ) : (
          <GenreTrendHeatmap range={range} chartData={chartData} series={series} />
        )}
      </div>

      {/* 2. Full-genre ranking: all observed genres, not a top-N-only view */}
      <div className="border border-hairline border-rule-strong bg-paper p-4">
        <h3 className="text-data font-semibold text-ink">
          All observed genres by total players
        </h3>
        <p className="mb-2 text-xs text-ink-faint">
          Ranked by concurrent players summed over the {rangeLabel} window
          (deduplicated per scrape pass). Game counts are per-pass observations
          summed across the window, not unique games.
        </p>
        {barData.length === 0 ? (
          <p className="p-6 text-ink-faint">
            No genre totals available for the {rangeLabel} window.
          </p>
        ) : (
          <>
            <ResponsiveContainer
              width="100%"
              height={Math.max(200, barData.length * 36 + 40)}
            >
              <BarChart
                data={barData}
                margin={{ top: 8, right: 56, bottom: 4, left: 8 }}
                layout="vertical"
              >
                <CartesianGrid stroke={tokens.colors.rule} horizontal={false} />
                <YAxis
                  dataKey="genre"
                  type="category"
                  width={140}
                  stroke={tokens.colors.ruleStrong}
                  tick={<ChartCategoryTick maxLength={20} />}
                  tickLine={false}
                />
                <XAxis
                  type="number"
                  tickFormatter={(v: number) => formatCompact(v)}
                  stroke={tokens.colors.ruleStrong}
                  tick={{ fill: tokens.colors.inkFaint, fontSize: 11 }}
                  tickLine={false}
                />
                <RechartsTooltip content={<GenreBarTooltip />} cursor={{ fill: tokens.colors.paperDeep }} />
                <Bar
                  dataKey="totalPlayers"
                  barSize={20}
                  radius={[0, 4, 4, 0]}
                  fill={tokens.colors.accent}
                >
                  <LabelList
                    dataKey="totalPlayers"
                    position="right"
                    formatter={(v: number) => formatCompact(v)}
                    className="fill-ink-faint"
                    fontSize={11}
                  />
                </Bar>
              </BarChart>
            </ResponsiveContainer>

            {/* Table twin: same numbers, accessible without hover */}
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-data">
                <thead>
                  <tr className="border-b border-hairline border-rule-strong text-left text-ink-faint">
                    <th scope="col" aria-sort={genreSortKey === "genre" ? (genreSortAsc ? "ascending" : "descending") : "none"} className="px-4 py-2 font-medium">
                      <button type="button" onClick={() => sortGenreTable("genre")} className="hover:text-accent">
                        Genre{genreSortKey === "genre" ? (genreSortAsc ? " ▲" : " ▼") : ""}
                      </button>
                    </th>
                    <th scope="col" aria-sort={genreSortKey === "players" ? (genreSortAsc ? "ascending" : "descending") : "none"} className="px-4 py-2 text-right font-medium">
                      <button type="button" onClick={() => sortGenreTable("players")} className="hover:text-accent">
                        Total players{genreSortKey === "players" ? (genreSortAsc ? " ▲" : " ▼") : ""}
                      </button>
                    </th>
                    <th scope="col" aria-sort={genreSortKey === "games" ? (genreSortAsc ? "ascending" : "descending") : "none"} className="px-4 py-2 text-right font-medium">
                      <button type="button" onClick={() => sortGenreTable("games")} className="hover:text-accent">
                        Game count{genreSortKey === "games" ? (genreSortAsc ? " ▲" : " ▼") : ""}
                      </button>
                    </th>
                    <th scope="col" aria-sort={genreSortKey === "pct" ? (genreSortAsc ? "ascending" : "descending") : "none"} className="px-4 py-2 text-right font-medium">
                      <button type="button" onClick={() => sortGenreTable("pct")} className="hover:text-accent">
                        % of total{genreSortKey === "pct" ? (genreSortAsc ? " ▲" : " ▼") : ""}
                      </button>
                    </th>
                  </tr>
                </thead>
                <tbody className="font-mono tabular-nums">
                  {sortedBarData.map((g, i) => {
                    const pct = barData.length > 0 ? Math.round((g.totalPlayers / barData.reduce((sum, b) => sum + b.totalPlayers, 0)) * 100) : 0;
                    return (
                      <tr
                        key={g.genre}
                        className={`border-b border-hairline border-rule last:border-b-0 ${
                          i < 3 ? "bg-paper-deep" : ""
                        }`}
                      >
                        <td title={g.genre} className="px-4 py-2 font-medium text-accent">{g.genre}</td>
                        <td className="px-4 py-2 text-right tabular-nums text-ink">
                          {formatCount(g.totalPlayers)}
                        </td>
                        <td className="px-4 py-2 text-right tabular-nums text-ink-soft">
                          {formatCount(g.gameCount)}
                        </td>
                        <td className="px-4 py-2 text-right tabular-nums text-ink-xxxsoft">
          {pct}%
        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function TrendTableView({
  chartData,
  series,
}: {
  chartData: GenreHeatmapRow[];
  series: TrendSeries[];
}) {
  return (
    <div className="max-h-[360px] overflow-auto">
      <table className="w-full text-data">
        <caption className="sr-only">
          Observed concurrent player counts by genre and scrape timestamp
        </caption>
        <thead className="sticky top-0 bg-paper">
          <tr className="border-b border-hairline border-rule-strong text-left text-ink-faint">
            <th scope="col" className="px-4 py-2 font-medium">Timestamp (UTC)</th>
            {series.map((item) => (
              <th key={item.key} scope="col" className="px-4 py-2 text-right font-medium">
                {item.key}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="font-mono tabular-nums">
          {chartData.map((row) => {
            const gameCounts: string[] = [];
            series.forEach((item) => {
              const value = row.values.get(item.key);
              const gameSet = row.gameNames.get(item.key);
              if (value !== undefined) {
                gameCounts.push(formatCount(value) + (gameSet && gameSet.size > 0 ? ` (${gameSet.size} games)` : ""));
              } else {
                gameCounts.push("—");
              }
            });
            return (
              <tr key={row.t} className="border-b border-hairline border-rule last:border-b-0">
                <td className="px-4 py-2 text-ink-soft">{formatUtcDateTime(row.timestamp)}</td>
                {series.map((item, i) => (
                  <td key={item.key} className="px-4 py-2 text-right text-ink">
                    {gameCounts[i]}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function GenreTrendHeatmap({
  range,
  chartData,
  series,
}: {
  range: GenreRangeKey;
  chartData: GenreHeatmapRow[];
  series: TrendSeries[];
}) {
  const [selectedGenre, setSelectedGenre] = useState("all");
  const [normalized, setNormalized] = useState(false);
  const activeGenre = series.some((item) => item.key === selectedGenre)
    ? selectedGenre
    : "all";
  const visibleSeries =
    activeGenre === "all" ? series : series.filter((item) => item.key === activeGenre);
  const cellWidth = getHeatmapCellWidth(chartData.length);
  const labelWidth = 176;
  const tickLimit = range === "3h" || range === "1d" || range === "1mo" ? 4 : 7;
  const tickIndexes = getHeatmapTickIndexes(chartData.length, tickLimit);
  const maxPlayers = chartData.reduce((max, point) => {
    for (const value of point.values.values()) max = Math.max(max, value);
    return max;
  }, 0);
  const maxByGenre = new Map<string, number>();
  for (const genre of series) {
    maxByGenre.set(
      genre.key,
      chartData.reduce(
        (max, point) => Math.max(max, point.values.get(genre.key) ?? 0),
        0,
      ),
    );
  }
  const colorScaleMax = normalized ? 1 : maxPlayers;
  const tableWidth = labelWidth + chartData.length * cellWidth;

  return (
    <section aria-label="Genre popularity heatmap">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <label className="flex items-center gap-2 text-xs text-ink-soft">
          Inspect genre
          <select
            aria-label="Genre to inspect in heatmap"
            className="border border-rule-strong bg-ground px-2 py-1 text-data text-ink"
            value={activeGenre}
            onChange={(event) => setSelectedGenre(event.target.value)}
          >
            <option value="all">All genres</option>
            {series.map((item) => (
              <option key={item.key} value={item.key}>{item.key}</option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2 text-xs text-ink-soft">
          <input
            type="checkbox"
            checked={normalized}
            onChange={(event) => setNormalized(event.target.checked)}
          />
          Normalize each genre to its peak
        </label>
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-3 text-xs text-ink-soft">
        <span>{normalized ? "Relative to each genre peak" : "Concurrent players"}</span>
        <div
          role="img"
          aria-label={
            normalized
              ? "Color scale from zero to one hundred percent of each genre's peak"
              : `Color scale from zero to ${formatCount(maxPlayers)} concurrent players`
          }
          className="h-3 w-48 border border-rule-strong"
          style={{
            background: `linear-gradient(to right, ${getHeatmapCellColor(0, colorScaleMax)}, ${getHeatmapCellColor(colorScaleMax, colorScaleMax)})`,
          }}
        />
        <span>{normalized ? "0%" : "0 players"}</span>
        <span>
          {normalized ? "100%" : `${formatCount(maxPlayers)} players`}
        </span>
      </div>

      <p className="mb-2 text-xs text-ink-faint">
        {chartData.length} observed scrape {chartData.length === 1 ? "pass" : "passes"} from{" "}
        {formatUtcDateTime(chartData[0].timestamp)} to{" "}
        {formatUtcDateTime(chartData[chartData.length - 1].timestamp)}. Blank cells are missing
        observations; no values are inferred. Each cell shows total concurrent players for that
        genre at that scrape pass. Hover for per-game details.
      </p>

      <div className="max-h-[560px] overflow-auto border-y border-rule">
        <table
          className="table-fixed border-separate border-spacing-0 text-data"
          style={{ width: `${tableWidth}px`, minWidth: `${tableWidth}px` }}
        >
          <caption className="sr-only">
            Concurrent player counts by genre and observed scrape timestamp in UTC. Empty cells
            indicate no observation. Each cell&apos;s tooltip includes per-game breakdown..
          </caption>
          <thead>
            <tr>
              <th
                scope="col"
                className="sticky left-0 top-0 z-30 w-44 border-b border-rule-strong bg-paper px-3 py-2 text-left font-medium text-ink-faint"
                style={{ width: labelWidth, minWidth: labelWidth }}
              >
                Genre
              </th>
              {chartData.map((point, index) => (
                <th
                  key={point.t}
                  scope="col"
                  title={formatUtcDateTime(point.timestamp)}
                  className="sticky top-0 z-20 border-b border-rule-strong bg-paper p-0 text-center font-medium text-ink-faint"
                  style={{ width: cellWidth, minWidth: cellWidth, height: 54 }}
                >
                  {tickIndexes.has(index) && (
                    <span className="block whitespace-nowrap px-1 text-[10px]">
                      {formatGenreAxisDate(point.t, range)}
                    </span>
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visibleSeries.map((genre) => {
              const genreMax = maxByGenre.get(genre.key) ?? 0;
              return (
                <tr key={genre.key}>
                  <th
                    scope="row"
                    title={genre.key}
                    className="sticky left-0 z-10 max-w-44 truncate border-b border-r border-rule bg-paper px-3 py-1 text-left font-medium text-ink"
                    style={{ width: labelWidth, minWidth: labelWidth, height: 30 }}
                  >
                    {genre.key}
                  </th>
                  {chartData.map((point) => {
                    const value = point.values.get(genre.key);
                    const observed = value !== undefined;
                    const cellMax = normalized ? genreMax : maxPlayers;
                    const colorValue = normalized && observed && genreMax > 0
                      ? value / genreMax
                      : value ?? 0;
                    const colorMax = normalized ? 1 : cellMax;
                    // Build tooltip with per-game breakdown
                    let tooltipLines: string[] = [];
                    if (observed && point.gameNames.has(genre.key)) {
                      const gameSet = point.gameNames.get(genre.key)!;
                      // Only show game breakdown if we have game names tracked
                      if (gameSet.size > 0) {
                        tooltipLines.push(`${genre.key}: ${formatCount(value)} players across ${gameSet.size} games`);
                        // Show first few game names if available
                        const gameList = Array.from(gameSet).slice(0, 3);
                        if (gameList.length > 0) {
                          tooltipLines.push(`Games: ${gameList.join(", ")}`);
                          if (gameSet.size > 3) {
                            tooltipLines.push(`+${gameSet.size - 3} more games`);
                          }
                        }
                      } else if (observed) {
                        tooltipLines.push(`${genre.key}: ${formatCount(value)} players`);
                      } else {
                        tooltipLines.push(`${genre.key}: No observation`);
                      }
                    } else if (observed) {
                      tooltipLines.push(`${genre.key}: ${formatCount(value)} players`);
                    } else {
                      tooltipLines.push(`${genre.key}: No observation`);
                    }
                    const title = tooltipLines.join("\n");
                    return (
                      <td
                        key={point.t}
                        title={title}
                        aria-label={title}
                        className="border-b border-r border-ground p-0"
                        style={{ width: cellWidth, minWidth: cellWidth, height: 30 }}
                      >
                        <span
                          aria-hidden="true"
                          className="block h-6 w-full"
                          style={{
                            backgroundColor: observed
                              ? getHeatmapCellColor(colorValue, colorMax)
                              : tokens.colors.paper,
                            backgroundImage: observed
                              ? undefined
                              : `repeating-linear-gradient(135deg, transparent, transparent 3px, ${tokens.colors.rule} 3px, ${tokens.colors.rule} 4px)`,
                          }}
                        />
                        <span className="sr-only">{title}</span>
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
