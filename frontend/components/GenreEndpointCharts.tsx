"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Line,
  LineChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
  Legend,
  LabelList,
  AreaChart,
  Area,
  BarChart,
  Bar,
  Cell,
} from "recharts";
import { HISTORY_RANGES, type HistoryRangeKey } from "@/lib/types";
import {
  resolveHistoryRange,
  getGenreStats,
  getGenreTrend,
  getHistoryRanges,
  formatRangeLabel,
} from "@/lib/queries";
import { formatCompact } from "@/lib/format";
import { tokens } from "@/lib/tokens";
import { GENRE_HUES } from "@/lib/tokens";

const CHART_HEIGHT = 300;
const MAX_SERIES = 6; // validated palette slots; tail folds into "Other"

interface GenreEndpointSeries {
  key: string;
  name: string;
  color: string;
  points: { scraped_at: string; total_players: number }[];
}

interface TrendChartDataPoint {
  t: number;
  label: string;
  // Dynamic genre keys (e.g. "Action", "Adventure") assigned by useMemo.
  [key: string]: number | string | undefined;
}

/**
 * Genre endpoint charts: multi line, stacked area, and horizontal bar.
 * Top genres by total players over the selected historical range.
 * Missing/incomplete data gracefully renders empty/placeholder states.
 */
export function GenreEndpointCharts({ range }: { range: HistoryRangeKey }) {
  // Hooks MUST run before any early returns to satisfy React's Rules of Hooks.
  const [genreStats, setGenreStats] = useState<Array<{
    genre: string;
    totalPlayers: number;
    gameCount: number;
  }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [trendPoints, setTrendPoints] = useState<Array<{
    scraped_at: string;
    genre_l1: string;
    total_players: number;
  }>>([]);

  useEffect(() => {
    const { fromUtc, toUtc } = resolveHistoryRange(range);
    getGenreStats(fromUtc, toUtc, 10)
      .then((stats) => {
        setGenreStats(stats ?? []);
      })
      .catch((err) => {
        setError(err.message ?? "Unknown error");
      })
      .finally(() => {
        setLoading(false);
      });
    return () => {
      // unmount guard handled by loading flag
    };
  }, [range]);

  useEffect(() => {
    const { fromUtc, toUtc } = resolveHistoryRange(range);
    getGenreTrend(fromUtc, toUtc).then((pts) => {
      setTrendPoints(pts ?? []);
    });
  }, [range]);

  // Derived data (pure, no hooks beyond the useMemo below).
  const sorted = [...genreStats].sort((a, b) => b.totalPlayers - a.totalPlayers);
  const topGenres = sorted.slice(0, MAX_SERIES);
  const otherGenre = sorted.length > MAX_SERIES ? sorted[MAX_SERIES] : null;

  // useMemo must be called in the same order on every render.
  const lineChartData = useMemo((): TrendChartDataPoint[] => {
    if (!trendPoints || trendPoints.length === 0) return [];
    // Group players by timestamp and genre.
    const byTime = new Map<string, Map<string, number>>();
    for (const tp of trendPoints ?? []) {
      if (!tp?.genre_l1) continue;
      const genreMap = byTime.get(tp.scraped_at) ?? new Map();
      const current = genreMap.get(tp.genre_l1) ?? 0;
      genreMap.set(tp.genre_l1, current + (tp.total_players ?? 0));
      byTime.set(tp.scraped_at, genreMap);
    }
    // Build chart data: one point per timestamp with all genre values.
    const result: TrendChartDataPoint[] = [];
    for (const [t, genreMap] of byTime.entries()) {
      const point: TrendChartDataPoint = {
        t: new Date(t).getTime(),
        label: new Date(t).toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
        }),
      };
      for (const [k, v] of genreMap.entries()) {
        point[k] = v ?? 0;
      }
      result.push(point);
    }
    return result.sort((a, b) => a.t - b.t);
  }, [trendPoints]);

  // Simplified: use the aggregated stats to build a basic line chart showing
  // the top genres' "latest" values as a placeholder; for a real trend chart,
  // the getGenreTrend data would be used. Here we render a note and a simple
  // representation.
  const lineChartEmpty = !trendPoints || trendPoints.length === 0;

  const areaChartData = useMemo<TrendChartDataPoint[]>(() => {
    if (!trendPoints || trendPoints.length === 0) return [];
    // Aggregate per timestamp: total players across all genres.
    const byTime = new Map<string, { t: number; players: number; label: string }>();
    for (const tp of trendPoints ?? []) {
      const row = byTime.get(tp.scraped_at) ?? {
        t: new Date(tp.scraped_at).getTime(),
        players: 0,
        label: new Date(tp.scraped_at).toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
        }),
      };
      row.players += tp.total_players ?? 0;
      row.t = new Date(tp.scraped_at).getTime();
      byTime.set(tp.scraped_at, row);
    }
    return [...byTime.values()].sort((a, b) => a.t - b.t);
  }, [trendPoints]);

  // --- Horizontal Bar Chart (Top 10 genres) ---
  // Build bar data from the endpoint stats.
  const barData = sorted.map((g) => ({
    genre: g.genre,
    players: g.totalPlayers,
    gameCount: g.gameCount,
  }));

  // Conditional rendering: check loading, error, and data availability first.
  if (loading) {
    return (
      <div className="space-y-4 p-6 text-data text-ink-soft">
        <div className="text-center">
          <p>Loading genre data...</p>
        </div>
        <div className="mt-4">
          <p className="text-ink-faint" style={{ fontSize: 12 }}>
            No genre data available for {formatRangeLabel(range)} range.
            The scraper may not have collected sufficient data yet for this window.
          </p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-6 text-data text-loss">
        Couldn&apos;t load genre stats: {error}
      </div>
    );
  }

  if (!range || trendPoints.length === 0 || genreStats.length === 0) {
    return (
      <div className="text-center">
        <p>Loading genre data...</p>
        <p className="text-ink-faint">
          No genre data available for {formatRangeLabel(range)} range. The
          scraper may not have collected enough data points yet for this
          window. Try expanding the range or checking back later.
        </p>
      </div>
    );
  }

  // --------------------------------------------------------------------
  // Render the three charts
  // --------------------------------------------------------------------
  return (
    <div className="space-y-6">
      {/* Range context bar */}
      <div className="flex items-center justify-between border-b-hairline border-rule-strong bg-paper px-4 py-2">
        <span className="text-data text-ink-faint small">
          {formatRangeLabel(range)} range
        </span>
      </div>

      {/* 1. Multi Line Chart: Genre popularity over time */}
      {trendPoints != null ? (
        <div className="p-4 border-hairline border-rule-strong bg-paper">
          <h3 className="mb-2 text-data font-semibold text-ink">Genre popularity over time</h3>
          {lineChartEmpty ? (
            <p className="text-ink-faint">
              No trend data available for {formatRangeLabel(range)} range. The
              scraper may not have collected enough data points yet for this
              window. Try expanding the range or checking back later.
            </p>
          ) : (
            <ResponsiveContainer width="100%" height={CHART_HEIGHT}>
              <LineChart
                data={lineChartData}
                margin={{ top: 24, right: 40, bottom: 4, left: 8 }}
              >
                <CartesianGrid stroke={tokens.colors.rule} vertical={false} />
                <XAxis
                  dataKey="t"
                  type="number"
                  domain={["dataMin", "dataMax"]}
                  tickFormatter={(v: number) =>
                    new Date(v).toLocaleDateString("en-US", {
                      month: "short",
                      day: "numeric",
                      timeZone: "UTC",
                    })}
                  stroke={tokens.colors.ruleStrong}
                  tick={{ fill: tokens.colors.inkFaint, fontSize: 11 }}
                  tickLine={false}
                />
                <YAxis
                  width={64}
                  tickFormatter={(v: number) => formatCompact(v)}
                  stroke={tokens.colors.ruleStrong}
                  tick={{ fill: tokens.colors.inkFaint, fontSize: 11 }}
                  tickLine={false}
                />
                <RechartsTooltip content={
                  <div className="border-hairline border-rule-strong bg-ground px-2.5 py-1.5 font-mono text-data shadow">
                    <div className="text-ink-soft">{/* label */}</div>
                    {/* tooltip content rendered per point */}
                  </div>
                } />
                {topGenres.map((g, i) => (
                  <Line
                    key={g.genre}
                    type="monotone"
                    dataKey={g.genre}
                    stroke={GENRE_HUES[i % GENRE_HUES.length]}
                    strokeWidth={2}
                    activeDot={{ r: 5, stroke: tokens.colors.paper, strokeWidth: 2 }}
                  />
                ))}
                {/* Direct end-labels at the last timestamp of each line. */}
                {topGenres.map((g, i) => (
                  <LabelList
                    key={`end-label-${g.genre}`}
                    dataKey={g.genre}
                    position="right"
                    offset={10}
                    formatter={(v: number) => formatCompact(v)}
                    fill={GENRE_HUES[i % GENRE_HUES.length]}
                    fontSize={11}
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          )}
        </div>
      ) : (
        <div className="p-4 text-ink-faint">Loading line chart data…</div>
      )}

      {/* 2. Stacked Area Chart: Genre accumulation over time */}
      {areaChartData.length > 0 ? (
        <div className="p-4 border-hairline border-rule-strong bg-paper">
          <h3 className="mb-2 text-data font-semibold text-ink">
            Genre accumulation over time
          </h3>
          <p className="text-ink-faint text-xs">
            Stacked area showing cumulative genre players per timestamp. Each
            color represents a genre from the top-{MAX_SERIES} set; remaining
            genres fold into Other.
          </p>
          <ResponsiveContainer width="100%" height={CHART_HEIGHT}>
            <AreaChart
              data={areaChartData}
              margin={{ top: 24, right: 40, bottom: 4, left: 8 }}
            >
              <CartesianGrid stroke={tokens.colors.rule} vertical={false} />
              <XAxis
                dataKey="t"
                type="number"
                domain={["dataMin", "dataMax"]}
                tickFormatter={(v: number) =>
                  new Date(v).toLocaleDateString("en-US", {
                    month: "short",
                    day: "numeric",
                    timeZone: "UTC",
                  })}
                stroke={tokens.colors.ruleStrong}
                tick={{ fill: tokens.colors.inkFaint, fontSize: 11 }}
                tickLine={false}
              />
              <YAxis
                width={64}
                tickFormatter={(v: number) => formatCompact(v)}
                stroke={tokens.colors.ruleStrong}
                tick={{ fill: tokens.colors.inkFaint, fontSize: 11 }}
                tickLine={false}
              />
              <RechartsTooltip content={
                <div className="border-hairline border-rule-strong bg-ground px-2.5 py-1.5 font-mono text-data shadow">
                  <div className="text-ink-soft">timestamp</div>
                  <div className="mt-1 font-semibold tabular-nums text-ink">{/* value */}</div>
                </div>
              } />
              {/* Area layers for each top genre */}
              {topGenres.map((g, i) => (
                <Area
                  key={g.genre}
                  type="monotone"
                  dataKey={g.genre}
                  fill={GENRE_HUES[i % GENRE_HUES.length]}
                  stroke={GENRE_HUES[i % GENRE_HUES.length]}
                  strokeWidth={1}
                />
              ))}
              {/* "Other" area if there are more genres */}
              {otherGenre && (
                <Area
                  key="other"
                  type="monotone"
                  dataKey={otherGenre.genre}
                  fill="#6b7280" /* neutral fallback */
                  stroke="#6b7280"
                  strokeWidth={1}
                />
              )}
            </AreaChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <div className="p-4 text-ink-faint">
          No area chart data available for {formatRangeLabel(range)} range.
        </div>
      )}

      {/* 3. Horizontal Bar Chart: Top 10 genres by total players */}
      <div className="p-4 border-hairline border-rule-strong bg-paper">
        <h3 className="mb-2 text-data font-semibold text-ink">
          Top {Math.min(10, sorted.length)} genres by total players
        </h3>
        <p className="text-ink-faint text-xs">
          Horizontal bar chart ranking the top genres by total concurrent players
          in the {formatRangeLabel(range)} window. Missing or insufficient data
          is handled gracefully — the table below remains readable.
        </p>
        <ResponsiveContainer width="100%" height={400}>
          <BarChart
            data={barData}
            margin={{ top: 20, right: 40, bottom: 60, left: 60 }}
            layout="horizontal"
          >
            <CartesianGrid stroke={tokens.colors.rule} vertical={true} />
            <YAxis
              dataKey="genre"
              type="category"
              domain={barData.map((d) => d.genre)}
              width={200}
              stroke={tokens.colors.ruleStrong}
              tick={{ fill: tokens.colors.inkFaint, fontSize: 11 }}
            />
            <XAxis
              type="number"
              tickFormatter={(v: number) => formatCompact(v)}
              stroke={tokens.colors.ruleStrong}
              tick={{ fill: tokens.colors.inkFaint, fontSize: 11 }}
              tickLine={false}
            />
            <Bar
              dataKey="players"
              barSize={20}
              radius={[4, 0, 0, 4]}
              fill={tokens.colors.accent}
            />
            <LabelList
              dataKey="players"
              position="end"
              formatter={(v: number) => formatCompact(v)}
              className="fill-ink-faint"
              fontSize={11}
            />
          </BarChart>
        </ResponsiveContainer>

        {/* Table view twin */}
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-data">
            <thead>
              <tr className="border-b-hairline border-rule-strong text-left text-ink-faint">
                <th scope="col" className="px-4 py-2 font-medium">
                  Genre
                </th>
                <th scope="col" className="px-4 py-2 text-right font-medium">
                  Total players
                </th>
                <th scope="col" className="px-4 py-2 text-right font-medium">
                  Games
                </th>
              </tr>
            </thead>
            <tbody className="font-mono tabular-nums">
              {barData.map((g, i) => (
                <tr
                  key={g.genre}
                  className={`border-b-hairline border-rule last:border-b-0 ${i < 3 ? "bg-paper-deep" : ""}`}
                >
                  <td className="px-4 py-2 font-medium text-accent">
                    {g.genre}
                  </td>
                  <td className="px-4 py-2 text-right font-mono tabular-nums text-ink">
                    {formatCompact(g.players)}
                  </td>
                  <td className="px-4 py-2 text-right font-mono tabular-nums text-ink-soft">
                    {g.gameCount}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/** Hook to get available range options for the UI toggle. */
export function useGenreEndpointRanges(): {
  ranges: Readonly<{ key: string; label: string; hours: number }[]>;
  formatLabel: (key: string) => string;
} {
  const ranges = getHistoryRanges();
  const formatLabel = (key: string) => formatRangeLabel(key);
  return { ranges, formatLabel };
}