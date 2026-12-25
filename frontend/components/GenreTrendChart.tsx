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
} from "recharts";
import { HISTORY_RANGES, type ChartCategory, type HistoryRangeKey } from "@/lib/types";
import { resolveHistoryRange, getGenreTrend, type GenreTrendPoint } from "@/lib/queries";
import { formatCompact, formatCount, formatUtc, truncateLabel } from "@/lib/format";
import { tokens } from "@/lib/tokens";
import { GENRE_HUES } from "@/lib/tokens";

const CHART_HEIGHT = 300;
const MAX_SERIES = 6; // validated palette slots; tail folds into "Other"

interface GenreTrendSeries {
  key: string;
  name: string;
  color: string;
  points: GenreTrendPoint[];
}

interface TrendChartDataPoint {
  t: number;
  label: string;
  [genre: string]: string | number | undefined;
}

/**
 * Genre popularity over time: one line per genre (top series by latest total
 * players; the rest fold into "Other"), summed per scrape pass with each game
 * counted once per pass. Range toggle reuses HISTORY_RANGES. Validated
 * categorical palette assigned by genre identity (alphabetical within the
 * visible set), never by rank. Legend for >= 2 series, direct end-labels,
 * crosshair tooltip, and a table-view twin.
 *
 * When `category` is given the trend covers that chart category's games only
 * (e.g. the /charts/top-trending page); otherwise it spans all categories.
 */
export function GenreTrendChart({
  range,
  category,
}: {
  range: HistoryRangeKey;
  category?: ChartCategory;
}) {
  const [points, setPoints] = useState<GenreTrendPoint[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showTable, setShowTable] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const { fromUtc, toUtc } = resolveHistoryRange(range);
    let cancelled = false;
    setPoints(null);
    setError(null);
    setIsLoading(true);
    getGenreTrend(fromUtc, toUtc, 5000, category)
      .then((p) => {
        if (!cancelled) setPoints(p);
      })
      .catch((err: Error) => {
        if (!cancelled) setError(err.message);
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [range, category]);

  const { series, empty } = useMemo(() => {
    if (!points || points.length === 0) {
      return { series: [] as GenreTrendSeries[], empty: true };
    }

    // Group points by genre, sorted by timestamp within each genre.
    const byGenre = new Map<string, GenreTrendPoint[]>();
    for (const p of points) {
      const arr = byGenre.get(p.genre_l1) ?? [];
      arr.push(p);
      byGenre.set(p.genre_l1, arr);
    }
    for (const arr of byGenre.values()) {
      arr.sort((a, b) => a.scraped_at.localeCompare(b.scraped_at));
    }

    // Latest pass timestamp across all data.
    const latestPass = Math.max(...points.map((p) => Date.parse(p.scraped_at)));

    // Total players per genre at the latest pass (for ranking).
    const genreTotals = new Map<string, number>();
    for (const [genre, pts] of byGenre) {
      const latest = pts.filter((p) => Date.parse(p.scraped_at) === latestPass);
      const total = latest.reduce((sum, p) => sum + p.total_players, 0);
      genreTotals.set(genre, total);
    }

    // Top MAX_SERIES by latest total, sorted alphabetically for stable
    // color-by-identity assignment within the visible set.
    const topGenres = [...genreTotals.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, MAX_SERIES)
      .map(([g]) => g)
      .sort();

    const otherGenres = [...genreTotals.keys()].filter((g) => !topGenres.includes(g));

    const series: GenreTrendSeries[] = [];
    topGenres.forEach((genre, i) => {
      series.push({
        key: genre,
        name: genre,
        color: GENRE_HUES[i % GENRE_HUES.length],
        points: byGenre.get(genre) ?? [],
      });
    });

    // Fold the tail into "Other", aggregated per pass.
    if (otherGenres.length > 0) {
      const otherByPass = new Map<string, { players: number; count: number }>();
      for (const genre of otherGenres) {
        for (const p of byGenre.get(genre) ?? []) {
          const acc = otherByPass.get(p.scraped_at) ?? { players: 0, count: p.game_count };
          acc.players += p.total_players;
          acc.count += p.game_count;
          otherByPass.set(p.scraped_at, acc);
        }
      }
      const otherPoints = [...otherByPass.entries()]
        .map(([scraped_at, acc]) => ({
          scraped_at,
          genre_l1: "Other",
          total_players: acc.players,
          game_count: acc.count,
        }))
        .sort((a, b) => a.scraped_at.localeCompare(b.scraped_at));
      series.push({
        key: "Other",
        name: "Other",
        color: tokens.colors.inkSoft,
        points: otherPoints,
      });
    }

    return { series, empty: series.length === 0 };
  }, [points]);

  // Transform to Recharts shape: one row per timestamp, one column per series.
  const chartData = useMemo((): TrendChartDataPoint[] => {
    const byTime = new Map<string, TrendChartDataPoint>();
    for (const s of series) {
      for (const p of s.points) {
        let row = byTime.get(p.scraped_at);
        if (!row) {
          row = { t: new Date(p.scraped_at).getTime(), label: formatUtc(p.scraped_at) };
          byTime.set(p.scraped_at, row);
        }
        row[s.key] = p.total_players;
      }
    }
    return [...byTime.values()].sort((a, b) => a.t - b.t);
  }, [series]);

  const seriesByKey = new Map(series.map((s) => [s.key, s]));

  function fmtTick(t: number): string {
    const d = new Date(t);
    const month = d.toLocaleString("en-US", { month: "short", timeZone: "UTC" });
    const day = d.getUTCDate();
    return `${month} ${day}`;
  }

  function GenreTrendTooltip({
    active,
    payload,
    label,
    seriesMap,
  }: {
    active?: boolean;
    payload?: any[];
    label?: string | number;
    seriesMap: Map<string, GenreTrendSeries>;
  }) {
    if (!active || !payload || payload.length === 0) return null;

    return (
      <div className="border-hairline border-rule-strong bg-ground px-2.5 py-1.5 font-mono text-data shadow">
        <div className="text-ink-soft">{label}</div>
        {payload.map((entry) => {
          const seriesInfo = seriesMap.get(entry.dataKey);
          const color = seriesInfo ? seriesInfo.color : tokens.colors.inkFaint;
          return (
            <div key={entry.dataKey} className="mt-0.5 flex items-baseline gap-1.5">
              <span
                aria-hidden
                className="inline-block h-0.5 w-3 rounded"
                style={{ backgroundColor: color }}
              />
              <span className="font-semibold tabular-nums text-ink">{entry.dataKey}</span>
              <span className="text-ink-faint">{formatCount(entry.value)} players</span>
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {error ? (
        <div className="p-6 text-data text-loss">
          Couldn&apos;t load genre trends: {error}
        </div>
      ) : isLoading ? (
        <div className="p-6 text-data text-ink-faint" role="status">
          Loading historical player counts…
        </div>
      ) : empty ? (
        <div className="p-6 text-data text-ink-soft">
          No genre data in this window. Try a wider range.
        </div>
      ) : showTable ? (
        <GenreTrendTableView chartData={chartData} series={series} />
      ) : (
        <div className="relative" style={{ height: CHART_HEIGHT }}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={chartData}
              margin={{ top: 24, right: 110, bottom: 4, left: 8 }}
            >
              <CartesianGrid stroke={tokens.colors.rule} vertical={false} />
              <XAxis
                dataKey="t"
                type="number"
                scale="time"
                domain={["dataMin", "dataMax"]}
                tickFormatter={fmtTick}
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
              <RechartsTooltip content={<GenreTrendTooltip seriesMap={seriesByKey} />} />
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
        </div>
      )}
    </div>
  );
}

function rangeLabel(key: HistoryRangeKey): string {
  return HISTORY_RANGES.find((r) => r.key === key)?.label ?? key;
}

function GenreTrendTableView({
  chartData,
  series,
}: {
  chartData: TrendChartDataPoint[];
  series: GenreTrendSeries[];
}) {
  if (chartData.length === 0) return null;

  // Columns: Timestamp + columns for each visible series
  const headers = ["Timestamp", ...series.map((s) => s.name)];

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-data">
        <thead>
          <tr className="border-b-hairline border-rule-strong text-left text-ink-faint">
            {headers.map((h) => (
              <th key={h} title={h} className="border-b-hairline border-rule px-4 py-2 font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="font-mono tabular-nums">
          {chartData.map((row, i) => (
            <tr key={row.t} className="border-b-hairline border-rule last:border-b-0">
              <td className="px-4 py-2 text-ink-soft">{row.label}</td>
              {series.map((s) => (
                <td key={s.key} className="px-4 py-2 text-right">
                  {row[s.key] !== undefined ? formatCount(row[s.key] as number) : "—"}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}