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
  BarChart,
  Bar,
} from "recharts";
import { resolveHistoryRange, getGenreTrend, formatRangeLabel, type GenreTrendPoint } from "@/lib/queries";
import { formatCompact, formatCount, formatGenreAxisDate, formatUtcDateTime, truncateLabel } from "@/lib/format";
import { genreColor, tokens } from "@/lib/tokens";
import { ChartCategoryTick } from "@/components/ChartCategoryTick";
import { HISTORY_RANGES, type HistoryRangeKey } from "@/lib/types";

const CHART_HEIGHT = 300;
interface TrendSeries {
  key: string;
  color: string;
}

interface TrendChartDataPoint {
  t: number;
  timestamp: string;
  // Dynamic series keys assigned from observed genre_l1 values.
  [key: string]: number | string | undefined;
}

interface BarDatum {
  genre: string;
  totalPlayers: number;
  gameCount: number;
}

export const GENRE_RANGES = HISTORY_RANGES;
export type GenreRangeKey = HistoryRangeKey;

/**
 * Genre endpoint charts: multi-line trend and full-genre ranking.
 * One paginated getGenreTrend read feeds both: per-pass series for every
 * observed genre and window totals for the detailed ranking.
 */
export function GenreEndpointCharts({ range }: { range: GenreRangeKey }) {
  const [points, setPoints] = useState<GenreTrendPoint[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showTrendTable, setShowTrendTable] = useState(false);
  type GenreSortKey = "genre" | "players" | "games";
  const [genreSortKey, setGenreSortKey] = useState<GenreSortKey>("players");
  const [genreSortAsc, setGenreSortAsc] = useState(false);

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

  // Window totals rank every observed genre for the detailed list. Per-pass
  // values build a line series for every genre. getGenreTrend already
  // deduplicates games per pass, so no re-deduplication is needed here.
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
    const barData = ranked;

    const allGenres = [...ranked.map((item) => item.genre)].sort((a, b) => a.localeCompare(b));
    const series: TrendSeries[] = allGenres.map((genre) => ({
      key: genre,
      color: genreColor(genre),
    }));

    // One row per scrape pass, one column per series.
    const byTime = new Map<string, TrendChartDataPoint>();
    const row = (scraped_at: string): TrendChartDataPoint => {
      let r = byTime.get(scraped_at);
      if (!r) {
        r = { t: new Date(scraped_at).getTime(), timestamp: scraped_at };
        byTime.set(scraped_at, r);
      }
      return r;
    };
    for (const p of points) {
      const genre = p.genre_l1 || "Uncategorized";
      const key = allGenres.includes(genre) ? genre : null;
      if (key === null) continue;
      const r = row(p.scraped_at);
      r[key] = (r[key] as number | undefined ?? 0) + p.total_players;
    }

    const chartData = [...byTime.values()].sort((a, b) => a.t - b.t);
    return { series, chartData, barData };
  }, [points]);

  const seriesByKey = new Map(series.map((s) => [s.key, s]));
  const sortedBarData = useMemo(() => {
    return [...barData].sort((a, b) => {
      let result = 0;
      if (genreSortKey === "genre") result = a.genre.localeCompare(b.genre);
      if (genreSortKey === "players") result = a.totalPlayers - b.totalPlayers;
      if (genreSortKey === "games") result = a.gameCount - b.gameCount;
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

  function TrendTooltip({
    active,
    payload,
  }: {
    active?: boolean;
    payload?: any[];
  }) {
    if (!active || !payload || payload.length === 0) return null;
    const timestamp = payload[0]?.payload?.timestamp;
    return (
      <div className="border-hairline border-rule-strong bg-ground px-2.5 py-1.5 font-mono text-data shadow">
        <div className="text-ink-soft">
          {typeof timestamp === "string" ? formatUtcDateTime(timestamp) : "Timestamp unavailable"}
        </div>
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
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-data font-semibold text-ink">Genre popularity over time</h3>
            <p className="mb-2 text-xs text-ink-faint">
              Concurrent players per observed genre at each scrape pass, {rangeLabel.toLowerCase()} window.
              All genres remain available in the legend and detailed table.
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
                  </tr>
                </thead>
                <tbody className="font-mono tabular-nums">
                  {sortedBarData.map((g, i) => (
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

function TrendTableView({
  chartData,
  series,
}: {
  chartData: TrendChartDataPoint[];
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
          {chartData.map((row) => (
            <tr key={row.t} className="border-b border-hairline border-rule last:border-b-0">
              <td className="px-4 py-2 text-ink-soft">{formatUtcDateTime(row.timestamp)}</td>
              {series.map((item) => (
                <td key={item.key} className="px-4 py-2 text-right text-ink">
                  {row[item.key] === undefined ? "—" : formatCount(Number(row[item.key]))}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
