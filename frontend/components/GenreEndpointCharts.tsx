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
} from "recharts";
import { resolveHistoryRange, getGenreTrend, formatRangeLabel, type GenreTrendPoint } from "@/lib/queries";
import { formatCompact, formatCount, formatGenreAxisDate, formatUtc, truncateLabel } from "@/lib/format";
import { tokens, GENRE_HUES } from "@/lib/tokens";
import { ChartCategoryTick } from "@/components/ChartCategoryTick";

const CHART_HEIGHT = 300;
const MAX_SERIES = 6; // validated palette slots; tail folds into "Other"
const BAR_COUNT = 10;

interface TrendSeries {
  key: string;
  color: string;
}

interface TrendChartDataPoint {
  t: number;
  label: string;
  // Dynamic series keys (e.g. "Action", "Other") assigned by useMemo.
  [key: string]: number | string | undefined;
}

interface BarDatum {
  genre: string;
  totalPlayers: number;
  gameCount: number;
}

// Range options for the genres page toggle — 3h and daily excluded; 3 days minimum.
export const GENRE_RANGES = [
  { key: "3d", label: "Every 3 days", hours: 72 },
  { key: "1w", label: "Weekly", hours: 168 },
  { key: "1mo", label: "Monthly", hours: 720 },
] as const;

export type GenreRangeKey = (typeof GENRE_RANGES)[number]["key"];

/**
 * Genre endpoint charts: multi line, stacked area, and horizontal bar.
 * One paginated getGenreTrend read feeds all three: per-pass series for the
 * line/area charts, window totals for the bar ranking. Top genres ranked by
 * total players over the window; the tail folds into "Other".
 */
export function GenreEndpointCharts({ range }: { range: GenreRangeKey }) {
  const [points, setPoints] = useState<GenreTrendPoint[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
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

  // All three charts derive from one pass over the points: window totals rank
  // genres (bar chart, top 10) and pick the visible series (line/area, top 6
  // + "Other"); per-pass values build the time rows. getGenreTrend already
  // deduplicated games per pass, so no re-dedup here.
  const { series, chartData, barData } = useMemo(() => {
    if (points.length === 0) {
      return {
        series: [] as TrendSeries[],
        chartData: [] as TrendChartDataPoint[],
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
    const barData = ranked.slice(0, BAR_COUNT);

    const topGenres = ranked.slice(0, MAX_SERIES).map((r) => r.genre).sort();
    const topSet = new Set(topGenres);
    const hasOther = ranked.length > topGenres.length;

    const series: TrendSeries[] = topGenres.map((genre, i) => ({
      key: genre,
      color: GENRE_HUES[i % GENRE_HUES.length],
    }));
    if (hasOther) series.push({ key: "Other", color: tokens.colors.inkSoft });

    // One row per scrape pass, one column per series.
    const byTime = new Map<string, TrendChartDataPoint>();
    const row = (scraped_at: string): TrendChartDataPoint => {
      let r = byTime.get(scraped_at);
      if (!r) {
        r = { t: new Date(scraped_at).getTime(), label: formatUtc(scraped_at) };
        byTime.set(scraped_at, r);
      }
      return r;
    };
    for (const p of points) {
      const genre = p.genre_l1 || "Uncategorized";
      const key = topSet.has(genre) ? genre : hasOther ? "Other" : null;
      if (key === null) continue;
      const r = row(p.scraped_at);
      r[key] = (r[key] as number | undefined ?? 0) + p.total_players;
    }

    const chartData = [...byTime.values()].sort((a, b) => a.t - b.t);
    return { series, chartData, barData };
  }, [points]);

  const seriesByKey = new Map(series.map((s) => [s.key, s]));

  function TrendTooltip({
    active,
    payload,
    label,
  }: {
    active?: boolean;
    payload?: any[];
    label?: string | number;
  }) {
    if (!active || !payload || payload.length === 0) return null;
    return (
      <div className="border-hairline border-rule-strong bg-ground px-2.5 py-1.5 font-mono text-data shadow">
        <div className="text-ink-soft">{label}</div>
        {payload.map((entry) => {
          const color = seriesByKey.get(entry.dataKey)?.color ?? tokens.colors.inkFaint;
          return (
            <div key={entry.dataKey} className="mt-0.5 flex items-baseline gap-1.5">
              <span
                aria-hidden
                className="inline-block h-0.5 w-3 rounded"
                style={{ backgroundColor: color }}
              />
              <span className="font-semibold text-ink">{entry.dataKey}</span>
              <span className="tabular-nums text-ink-faint">
                {formatCount(Number(entry.value))} players
              </span>
            </div>
          );
        })}
      </div>
    );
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
        <h3 className="text-data font-semibold text-ink">Genre popularity over time</h3>
        <p className="mb-2 text-xs text-ink-faint">
          Concurrent players per genre at each scrape pass, {rangeLabel.toLowerCase()} window. Top{" "}
          {MAX_SERIES} genres shown; the tail folds into Other.
        </p>
        {series.length === 0 || chartData.length === 0 ? (
          <p className="p-6 text-ink-faint">
            No trend data available for the {rangeLabel} window.
          </p>
        ) : (
          <ResponsiveContainer width="100%" height={CHART_HEIGHT}>
            <LineChart data={chartData} margin={{ top: 24, right: 110, bottom: 4, left: 8 }}>
              <CartesianGrid stroke={tokens.colors.rule} vertical={false} />
              <XAxis
                dataKey="t"
                type="number"
                scale="time"
                domain={["dataMin", "dataMax"]}
                tickFormatter={(value: number) => formatGenreAxisDate(value, range)}
                tickCount={range === "3d" ? 7 : range === "1w" ? 7 : 5}
                minTickGap={24}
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
              <RechartsTooltip content={<TrendTooltip />} />
              <Legend
                verticalAlign="top"
                align="right"
                height={36}
                formatter={(value: string) => <span title={value}>{truncateLabel(value, 16)}</span>}
              />
              {series.map((s) => (
                <Line
                  key={s.key}
                  type="monotone"
                  dataKey={s.key}
                  stroke={s.color}
                  strokeWidth={2}
                  dot={false}
                  activeDot={{ r: 5, stroke: tokens.colors.paper, strokeWidth: 2 }}
                />
              ))}
              {/* Direct end-labels at the last timestamp of each line. */}
              {series.map((s) => (
                <LabelList
                  key={`end-label-${s.key}`}
                  dataKey={s.key}
                  position="right"
                  offset={10}
                  formatter={(v: number) => formatCompact(v)}
                  fill={s.color}
                  fontSize={11}
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>

      {/* 2. Stacked Area Chart: Genre accumulation over time */}
      <div className="border border-hairline border-rule-strong bg-paper p-4">
        <h3 className="text-data font-semibold text-ink">Genre accumulation over time</h3>
        <p className="mb-2 text-xs text-ink-faint">
          Same per-pass totals, stacked: each band is a genre&apos;s share of players across the
          top genres; the tail folds into Other.
        </p>
        {series.length === 0 || chartData.length === 0 ? (
          <p className="p-6 text-ink-faint">
            No accumulation data available for the {rangeLabel} window.
          </p>
        ) : (
          <ResponsiveContainer width="100%" height={CHART_HEIGHT}>
            <AreaChart data={chartData} margin={{ top: 24, right: 40, bottom: 4, left: 8 }}>
              <CartesianGrid stroke={tokens.colors.rule} vertical={false} />
              <XAxis
                dataKey="t"
                type="number"
                scale="time"
                domain={["dataMin", "dataMax"]}
                tickFormatter={(value: number) => formatGenreAxisDate(value, range)}
                tickCount={range === "3d" ? 7 : range === "1w" ? 7 : 5}
                minTickGap={24}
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
              <RechartsTooltip content={<TrendTooltip />} />
              <Legend
                verticalAlign="top"
                align="right"
                height={36}
                formatter={(value: string) => <span title={value}>{truncateLabel(value, 16)}</span>}
              />
              {series.map((s) => (
                <Area
                  key={s.key}
                  type="monotone"
                  dataKey={s.key}
                  stackId="genres"
                  fill={s.color}
                  fillOpacity={0.35}
                  stroke={s.color}
                  strokeWidth={1}
                />
              ))}
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>

      {/* 3. Horizontal Bar Chart: Top 10 genres by total players */}
      <div className="border border-hairline border-rule-strong bg-paper p-4">
        <h3 className="text-data font-semibold text-ink">
          Top {Math.min(BAR_COUNT, barData.length)} genres by total players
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
                    <th scope="col" className="px-4 py-2 font-medium">
                      Genre
                    </th>
                    <th scope="col" className="px-4 py-2 text-right font-medium">
                      Total players
                    </th>
                    <th scope="col" className="px-4 py-2 text-right font-medium">
                      Game count
                    </th>
                  </tr>
                </thead>
                <tbody className="font-mono tabular-nums">
                  {barData.map((g, i) => (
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
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
