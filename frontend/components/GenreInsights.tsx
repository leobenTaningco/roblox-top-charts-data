"use client";

import { useEffect, useMemo, useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  Legend,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  getGenreCombinationTrend,
  getGenreRankingComparison,
  resolveHistoryRange,
  type GenreCombinationTrendPoint,
  type GenreRankingComparison,
  type GenreRankingEntry,
} from "@/lib/queries";
import { GenreConcentrationChart } from "@/components/GenreConcentrationChart";
import {
  formatCompact,
  formatCount,
  formatGenreAxisDate,
  formatUtc,
} from "@/lib/format";
import { genreColor, tokens } from "@/lib/tokens";
import type { GenreRangeKey } from "@/components/GenreEndpointCharts";
import { CATEGORY_LABELS, type ChartCategory } from "@/lib/types";

const MAX_COMBINATION_SERIES = 6;
const RANKING_LIMIT = 10;

interface CombinationSeries {
  key: string;
  label: string;
  color: string;
}

interface CombinationChartRow {
  t: number;
  label: string;
  [key: string]: number | string | undefined;
}

export function GenreInsights({ range }: { range: GenreRangeKey }) {
  const [trend, setTrend] = useState<GenreCombinationTrendPoint[] | null>(null);
  const [trendError, setTrendError] = useState<string | null>(null);
  const [rankings, setRankings] = useState<GenreRankingComparison | null>(null);
  const [rankingError, setRankingError] = useState<string | null>(null);
  const [rankingLoading, setRankingLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setTrend(null);
    setTrendError(null);
    const { fromUtc, toUtc } = resolveHistoryRange(range);
    getGenreCombinationTrend(fromUtc, toUtc)
      .then((points) => {
        if (!cancelled) setTrend(points);
      })
      .catch((error: Error) => {
        if (!cancelled) setTrendError(error.message ?? "Unknown error");
      });
    return () => {
      cancelled = true;
    };
  }, [range]);

  useEffect(() => {
    let cancelled = false;
    const { fromUtc, toUtc } = resolveHistoryRange(range);
    getGenreRankingComparison(range)
      .then((result) => {
        if (!cancelled) setRankings(result);
      })
      .catch((error: Error) => {
        if (!cancelled) setRankingError(error.message ?? "Unknown error");
      })
      .finally(() => {
        if (!cancelled) setRankingLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [range]);

  const { series, chartData } = useMemo(() => {
    if (!trend?.length) {
      return { series: [] as CombinationSeries[], chartData: [] as CombinationChartRow[] };
    }

    const totals = new Map<string, { label: string; players: number }>();
    for (const point of trend) {
      const key = JSON.stringify([point.genre_l1, point.genre_l2]);
      const entry = totals.get(key) ?? {
        label: `${point.genre_l1} / ${point.genre_l2}`,
        players: 0,
      };
      entry.players += point.total_players;
      totals.set(key, entry);
    }
    const topKeys = [...totals.entries()]
      .sort((a, b) => b[1].players - a[1].players)
      .slice(0, MAX_COMBINATION_SERIES)
      .map(([key]) => key);
    const topSet = new Set(topKeys);
    const hasOther = totals.size > topKeys.length;
    const series: CombinationSeries[] = topKeys.map((key) => ({
      key,
      label: totals.get(key)!.label,
      color: genreColor(totals.get(key)!.label),
    }));
    if (hasOther) {
      series.push({ key: "other-combinations", label: "Other", color: tokens.colors.inkSoft });
    }

    const byTime = new Map<number, CombinationChartRow>();
    for (const point of trend) {
      const timestamp = Date.parse(point.scraped_at);
      const row =
        byTime.get(timestamp) ??
        ({
          t: timestamp,
          label: formatUtc(point.scraped_at),
        } as CombinationChartRow);
      const comboKey = JSON.stringify([point.genre_l1, point.genre_l2]);
      const seriesKey = topSet.has(comboKey)
        ? comboKey
        : hasOther
          ? "other-combinations"
          : null;
      if (seriesKey) {
        row[seriesKey] = (row[seriesKey] as number | undefined ?? 0) + point.total_players;
      }
      byTime.set(timestamp, row);
    }

    return {
      series,
      chartData: [...byTime.values()].sort((a, b) => a.t - b.t),
    };
  }, [trend]);

  return (
    <div className="mt-8 space-y-6">
      <GenreConcentrationChart />

      <section
        aria-labelledby="genre-combination-trend-heading"
        className="border border-hairline border-rule-strong bg-paper p-4"
      >
        <h2 id="genre-combination-trend-heading" className="text-data font-semibold text-ink">
          Genre combination popularity over time
        </h2>
        <p className="mb-2 text-xs text-ink-faint">
          Concurrent players for genre and subgenre pairs. Each game is counted once per scrape
          pass; only games with both genre levels are included. Games enriched with genre_l2 data
          only began being tracked from December 22, 2026 onward, which may bias combination rankings
          toward newer genre assignments in the displayed range.
        </p>
        {trendError ? (
          <p className="p-6 text-data text-loss">
            Couldn&apos;t load genre-combination trends: {trendError}
          </p>
        ) : trend === null ? (
          <p className="p-6 text-data text-ink-soft">Loading genre-combination trends…</p>
        ) : chartData.length === 0 ? (
          <p className="p-6 text-data text-ink-soft">
            No classified genre combinations in this range.
          </p>
        ) : (
          <ResponsiveContainer width="100%" height={320}>
            <LineChart data={chartData} margin={{ top: 24, right: 100, bottom: 4, left: 8 }}>
              <CartesianGrid stroke={tokens.colors.rule} vertical={false} />
              <XAxis
                dataKey="t"
                type="number"
                scale="time"
                domain={["dataMin", "dataMax"]}
                ticks={chartData.map((point) => point.t)}
                interval="preserveStartEnd"
                tickFormatter={(value: number) => formatGenreAxisDate(value, range)}
                tickCount={range === "3d" ? 7 : range === "1w" ? 7 : 5}
                minTickGap={24}
                stroke={tokens.colors.ruleStrong}
                tick={{ fill: tokens.colors.inkFaint, fontSize: 11 }}
                tickLine={false}
              />
              <YAxis
                width={64}
                tickFormatter={(value: number) => formatCompact(value)}
                stroke={tokens.colors.ruleStrong}
                tick={{ fill: tokens.colors.inkFaint, fontSize: 11 }}
                tickLine={false}
              />
              <RechartsTooltip
                labelFormatter={(_label, payload) => payload?.[0]?.payload?.label ?? ""}
                formatter={(value: number, key: string) => [
                  `${formatCount(value)} players`,
                  series.find((item) => item.key === key)?.label ?? key,
                ]}
              />
              <Legend verticalAlign="top" align="right" height={36} />
              {series.map((item) => (
                <Line
                  key={item.key}
                  type="linear"
                  dataKey={item.key}
                  name={item.label}
                  stroke={item.color}
                  strokeWidth={2}
                  dot={false}
                  activeDot={{ r: 5, stroke: tokens.colors.paper, strokeWidth: 2 }}
                  connectNulls={false}
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        )}
      </section>

      {rankingError ? (
        <p className="border border-hairline border-rule-strong bg-paper p-4 text-data text-loss">
          Couldn&apos;t load genre rankings: {rankingError}
        </p>
      ) : rankingLoading ? (
        <p className="border border-hairline border-rule-strong bg-paper p-4 text-data text-ink-soft">
          Loading genre rankings…
        </p>
      ) : rankings === null ? (
        <p className="border border-hairline border-rule-strong bg-paper p-4 text-data text-ink-soft">
          No genre ranking data is available yet.
        </p>
      ) : (
        <>
          <GenreRankingTable
            title="Genre rankings"
            description="Ranked by concurrent players in the latest available snapshot."
            current={rankings.genres.current}
            previous={rankings.genres.previous}
            currentAt={rankings.currentAt}
            previousAt={rankings.previousAt}
            previousByCategory={rankings.previousByCategory}
            combinations={false}
          />
          <GenreRankingTable
            title="Genre combination rankings"
            description="Ranked by concurrent players for classified genre and subgenre pairs."
            current={rankings.combinations.current}
            previous={rankings.combinations.previous}
            currentAt={rankings.currentAt}
            previousAt={rankings.previousAt}
            previousByCategory={rankings.previousByCategory}
            combinations
          />
        </>
      )}
    </div>
  );
}

function GenreRankingTable({
  title,
  description,
  current,
  previous,
  currentAt,
  previousAt,
  previousByCategory,
  combinations,
}: {
  title: string;
  description: string;
  current: GenreRankingEntry[];
  previous: GenreRankingEntry[];
  currentAt: string;
  previousAt: string | null;
  previousByCategory: Record<string, string | null>;
  combinations: boolean;
}) {
  const currentTop = current.slice(0, RANKING_LIMIT);
  const previousTop = previous.slice(0, RANKING_LIMIT);
  const currentRanks = new Map(current.map((entry) => [entry.key, entry.rank]));
  const previousRanks = new Map(previous.map((entry) => [entry.key, entry.rank]));
  const comers = previousAt
    ? currentTop.filter((entry) => !previousRanks.has(entry.key) || previousRanks.get(entry.key)! > RANKING_LIMIT)
    : [];
  const goers = previousAt
    ? previousTop.filter((entry) => !currentRanks.has(entry.key) || currentRanks.get(entry.key)! > RANKING_LIMIT)
    : [];
  const baselineTimestamps = Object.values(previousByCategory).filter(
    (timestamp): timestamp is string => timestamp !== null,
  );
  const categoryBaselinesDiffer =
    Object.values(previousByCategory).some((timestamp) => timestamp !== baselineTimestamps[0]) ||
    Object.values(previousByCategory).some((timestamp) => timestamp === null);

  return (
    <section aria-label={title} className="border border-hairline border-rule-strong bg-paper">
      <header className="border-b border-hairline border-rule-strong px-4 pb-2 pt-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-ink">{title}</h2>
        <p className="mt-1 text-xs text-ink-faint">{description}</p>
        <p className="mt-1 text-xs text-ink-faint">
          {previousAt
            ? `Rank movement compares the current top ${RANKING_LIMIT} with the latest archived snapshots at least 7 days earlier.`
            : "Weekly movement is unavailable until the archive has snapshots from at least 7 days earlier."}
        </p>
      </header>

      <div className="border-b border-hairline border-rule px-4 py-3">
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-faint">
          Comers and goers this week
        </h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <MovementList title={`Comers (${comers.length})`} rows={comers} combinations={combinations} />
          <MovementList title={`Goers (${goers.length})`} rows={goers} combinations={combinations} />
        </div>
      </div>

      {currentTop.length === 0 ? (
        <p className="p-4 text-data text-ink-soft">
          {combinations ? "No classified genre combinations." : "No genre ranking data."}
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-data">
            <thead>
              <tr className="border-b border-hairline border-rule-strong text-left text-ink-faint">
                <th scope="col" className="px-4 py-2 text-right font-medium">Rank</th>
                <th scope="col" className="px-4 py-2 font-medium">
                  {combinations ? "Genre combination" : "Genre"}
                </th>
                <th scope="col" className="px-4 py-2 text-right font-medium">Players</th>
                <th scope="col" className="px-4 py-2 text-right font-medium">Games</th>
                <th scope="col" className="px-4 py-2 text-right font-medium">Weekly movement</th>
              </tr>
            </thead>
            <tbody className="font-mono tabular-nums">
              {currentTop.map((entry) => {
                const oldRank = previousRanks.get(entry.key);
                return (
                  <tr
                    key={entry.key}
                    className={`border-b border-hairline border-rule last:border-b-0 ${
                      entry.rank <= 3 ? "bg-paper-deep" : ""
                    }`}
                  >
                    <td className="px-4 py-2 text-right text-ink-faint">#{entry.rank}</td>
                    <td className="px-4 py-2 font-medium text-accent">
                      {combinations ? `${entry.genre_l1} / ${entry.genre_l2}` : entry.genre_l1}
                    </td>
                    <td className="px-4 py-2 text-right text-ink">{formatCount(entry.total_players)}</td>
                    <td className="px-4 py-2 text-right text-ink-soft">{formatCount(entry.game_count)}</td>
                    <td className="px-4 py-2 text-right text-ink-soft">
                      {!previousAt ? "—" : oldRank === undefined ? "NEW" : movementLabel(oldRank, entry.rank)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="border-t border-hairline border-rule px-4 py-2 text-xs text-ink-faint">
        Current: {formatUtc(currentAt)}
        {previousAt ? ` · Newest baseline: ${formatUtc(previousAt)}` : ""}
      </p>
      {categoryBaselinesDiffer && (
        <div className="border-t border-hairline border-rule px-4 py-2 text-xs text-ink-faint">
          <span className="font-medium text-ink-soft">Category baselines:</span>{" "}
          {Object.entries(previousByCategory).map(([category, timestamp], index) => (
            <span key={category}>
              {index > 0 ? " · " : ""}
              {CATEGORY_LABELS[category as ChartCategory] ?? category}:{" "}
              {timestamp ? formatUtc(timestamp) : "No baseline observation"}
            </span>
          ))}
        </div>
      )}
    </section>
  );
}

function movementLabel(previousRank: number, currentRank: number): string {
  const places = previousRank - currentRank;
  if (places > 0) return `↑ ${places}`;
  if (places < 0) return `↓ ${Math.abs(places)}`;
  return "—";
}

function MovementList({
  title,
  rows,
  combinations,
}: {
  title: string;
  rows: GenreRankingEntry[];
  combinations: boolean;
}) {
  return (
    <div>
      <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-faint">{title}</h3>
      {rows.length === 0 ? (
        <p className="mt-1 text-xs text-ink-soft">No top-10 changes.</p>
      ) : (
        <ul className="mt-1 space-y-1 text-xs text-ink">
          {rows.map((entry) => (
            <li key={entry.key} className="flex justify-between gap-3">
              <span>{combinations ? `${entry.genre_l1} / ${entry.genre_l2}` : entry.genre_l1}</span>
              <span className="shrink-0 font-mono tabular-nums text-ink-faint">
                {formatCount(entry.total_players)} · #{entry.rank}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
