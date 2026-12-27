"use client";

import { useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ChartCategoryTick } from "@/components/ChartCategoryTick";
import type { GenreMarketGrowth, TrackedMarketGrowth } from "@/lib/queries";
import { formatCompact, formatCount, formatDelta, formatGrowthRate } from "@/lib/format";
import { tokens } from "@/lib/tokens";
import type { HistoryRangeKey } from "@/lib/types";

const LABELS: Record<HistoryRangeKey, string> = {
  "3h": "3 hours",
  "1d": "Daily",
  "3d": "3 days",
  "1w": "Weekly",
  "1mo": "Monthly",
};

interface GenreGrowthChartProps {
  range: HistoryRangeKey;
  market: TrackedMarketGrowth;
  byGenre: GenreMarketGrowth[];
  isLoading: boolean;
}

function formatPercentagePoints(value: number | null): string {
  return value === null ? "—" : `${formatGrowthRate(value)} pp`;
}

export const GenreGrowthChartContainer: React.FC<GenreGrowthChartProps> = ({
  range,
  market,
  byGenre,
  isLoading,
}) => {
  const [showTable, setShowTable] = useState(false);
  const chartRows = byGenre.filter(
    (genre): genre is GenreMarketGrowth & { percentage_point_difference: number } =>
      genre.percentage_point_difference !== null,
  );
  const maxMagnitude = Math.max(
    ...chartRows.map((genre) => Math.abs(genre.percentage_point_difference)),
    1,
  );
  const chartHeight = Math.max(200, chartRows.length * 34);

  return (
    <section className="space-y-4" aria-labelledby="genre-market-growth-title">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="genre-market-growth-title" className="text-sm font-medium text-ink">
            Genre growth vs. tracked chart population — {LABELS[range]}
          </h2>
          <p className="mt-1 text-xs text-ink-faint">
            Each game uses its first and latest observations in this window. This
            matched tracked-chart cohort excludes entrants, exits, and games without
            both observations rather than treating missing data as zero; it is not
            the entire Roblox market.
          </p>
        </div>
        <button
          type="button"
          aria-pressed={showTable}
          onClick={() => setShowTable((current) => !current)}
          className="shrink-0 text-xs underline underline-offset-2 hover:text-accent"
        >
          {showTable ? "Show chart" : "Show table"}
        </button>
      </div>

      {isLoading ? (
        <div aria-live="polite" className="p-4 text-ink-faint">
          Loading growth data…
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 border-y border-rule py-3 text-xs sm:grid-cols-5">
            <MarketStat label="Tracked games" value={formatCount(market.game_count)} />
            <MarketStat label="Baseline players" value={formatCount(market.baseline_players)} />
            <MarketStat label="Current players" value={formatCount(market.current_players)} />
            <MarketStat label="Player change" value={formatDelta(market.player_delta)} />
            <MarketStat label="Market growth" value={formatGrowthRate(market.growth_rate)} />
          </div>

          {byGenre.length === 0 ? (
            <div className="p-4 text-ink-faint">
              No genre growth data available for {LABELS[range]} range.
            </div>
          ) : showTable ? (
            <div className="overflow-x-auto">
              <table className="w-full text-data">
                <caption className="sr-only">
                  Exact genre and tracked chart population growth values for {LABELS[range]}
                </caption>
                <thead>
                  <tr className="border-b-hairline border-rule-strong text-left text-ink-faint">
                    <th scope="col" className="px-4 py-2 font-medium">Genre</th>
                    <th scope="col" className="px-4 py-2 text-right font-medium">Games</th>
                    <th scope="col" className="px-4 py-2 text-right font-medium">Baseline</th>
                    <th scope="col" className="px-4 py-2 text-right font-medium">Current</th>
                    <th scope="col" className="px-4 py-2 text-right font-medium">Change</th>
                    <th scope="col" className="px-4 py-2 text-right font-medium">Genre growth</th>
                    <th scope="col" className="px-4 py-2 text-right font-medium">Market growth</th>
                    <th scope="col" className="px-4 py-2 text-right font-medium">Difference (pp)</th>
                    <th scope="col" className="px-4 py-2 text-right font-medium">Relative growth</th>
                  </tr>
                </thead>
                <tbody className="font-mono tabular-nums">
                  {byGenre.map((genre) => (
                    <tr
                      key={genre.genre_l1}
                      className="border-b-hairline border-rule last:border-b-0"
                    >
                      <th scope="row" className="px-4 py-2 text-left font-sans text-ink">
                        {genre.genre_l1}
                      </th>
                      <td className="px-4 py-2 text-right">{formatCount(genre.game_count)}</td>
                      <td className="px-4 py-2 text-right">{formatCount(genre.baseline_players)}</td>
                      <td className="px-4 py-2 text-right">{formatCount(genre.current_players)}</td>
                      <td className="px-4 py-2 text-right">{formatDelta(genre.player_delta)}</td>
                      <td className="px-4 py-2 text-right">{formatGrowthRate(genre.growth_rate)}</td>
                      <td className="px-4 py-2 text-right">{formatGrowthRate(genre.market_growth_rate)}</td>
                      <td className="px-4 py-2 text-right">
                        {formatPercentagePoints(genre.percentage_point_difference)}
                      </td>
                      <td className="px-4 py-2 text-right">
                        {formatGrowthRate(genre.relative_growth_rate)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : chartRows.length === 0 ? (
            <div className="p-4 text-ink-faint">
              No percentage comparison is available for this window. Check that the
              tracked population has positive baseline players.
            </div>
          ) : (
            <div
              role="img"
              aria-label="Genre growth percentage-point difference from the tracked chart population"
            >
              <ResponsiveContainer width="100%" height={chartHeight}>
                <BarChart
                  layout="vertical"
                  data={chartRows}
                  margin={{ top: 8, right: 24, bottom: 8, left: 8 }}
                >
                  <CartesianGrid stroke={tokens.colors.rule} vertical={false} />
                  <XAxis
                    type="number"
                    domain={[-maxMagnitude, maxMagnitude]}
                    tickFormatter={(value: number) => `${formatCompact(value)} pp`}
                    tick={{ fill: tokens.colors.inkFaint, fontSize: 11 }}
                    tickLine={false}
                    axisLine={{ stroke: tokens.colors.ruleStrong }}
                  />
                  <YAxis
                    type="category"
                    dataKey="genre_l1"
                    width={130}
                    tick={<ChartCategoryTick />}
                    tickLine={false}
                    axisLine={{ stroke: tokens.colors.ruleStrong }}
                  />
                  <Tooltip
                    content={<GenreGrowthTooltip />}
                    cursor={{ fill: tokens.colors.paperDeep }}
                  />
                  <Bar
                    dataKey="percentage_point_difference"
                    barSize={22}
                    radius={[0, 2, 2, 0]}
                  >
                    {chartRows.map((genre) => (
                      <Cell
                        key={`cell-${genre.genre_l1}`}
                        fill={
                          genre.percentage_point_difference >= 0
                            ? tokens.colors.gain
                            : tokens.colors.loss
                        }
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}

          <p className="text-xs text-ink-faint">
            Difference (pp) = genre growth rate minus market growth rate. Relative
            growth = the genre&apos;s growth multiplier compared with the market
            multiplier; it is a separate percentage measure.
          </p>
        </>
      )}
    </section>
  );
};

function MarketStat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-ink-faint">{label}</div>
      <div className="mt-1 font-mono tabular-nums text-ink">{value}</div>
    </div>
  );
}

function GenreGrowthTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: { payload: GenreMarketGrowth }[];
}) {
  const genre = payload?.[0]?.payload;
  if (!active || !genre) return null;

  return (
    <div className="border-hairline border-rule-strong bg-ground px-2.5 py-1.5 font-mono text-data shadow">
      <div className="text-ink-soft">{genre.genre_l1}</div>
      <div className="mt-0.5 font-semibold tabular-nums text-ink">
        Growth-rate difference vs. market: {formatPercentagePoints(genre.percentage_point_difference)}
      </div>
      <div className="text-ink-faint">
        Genre growth rate: {formatGrowthRate(genre.growth_rate)} · Market growth rate: {formatGrowthRate(genre.market_growth_rate)}
      </div>
      <div className="text-ink-faint">
        {formatDelta(genre.player_delta)} players · {formatCount(genre.game_count)} games
      </div>
      <div className="text-ink-faint">
        Relative growth multiplier: {formatGrowthRate(genre.relative_growth_rate)}
      </div>
    </div>
  );
}
