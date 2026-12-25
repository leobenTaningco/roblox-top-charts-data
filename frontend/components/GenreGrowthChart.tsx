"use client";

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
import type { HistoryRangeKey } from "@/lib/types";
import { formatCount, formatDelta, formatGrowthRate } from "@/lib/format";
import type { GenreMarketGrowth, TrackedMarketGrowth } from "@/lib/queries";

interface GenreGrowthChartProps {
  range: HistoryRangeKey;
  market: TrackedMarketGrowth;
  byGenre: GenreMarketGrowth[];
}

const LABELS: Record<HistoryRangeKey, string> = {
  "3h": "3 hours",
  "1d": "Daily",
  "3d": "3 days",
  "1w": "Weekly",
  "1mo": "Monthly",
};

function formatPercentagePoints(value: number | null): string {
  return value === null ? "—" : `${formatGrowthRate(value)} pp`;
}

export const GenreGrowthChartContainer: React.FC<GenreGrowthChartProps> = ({
  range,
  market,
  byGenre,
}) => {
  const chartRows = byGenre.filter(
    (genre): genre is GenreMarketGrowth & { percentage_point_difference: number } =>
      genre.percentage_point_difference !== null,
  );
  const maxMagnitude = Math.max(
    ...chartRows.map((genre) => Math.abs(genre.percentage_point_difference)),
    1,
  );

  return (
    <section className="space-y-4" aria-labelledby="genre-market-growth-title">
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

      <div className="grid grid-cols-2 gap-3 border-y border-rule py-3 text-xs sm:grid-cols-5">
        <div>
          <div className="text-ink-faint">Tracked games</div>
          <div className="mt-1 font-mono tabular-nums text-ink">
            {formatCount(market.game_count)}
          </div>
        </div>
        <div>
          <div className="text-ink-faint">Baseline players</div>
          <div className="mt-1 font-mono tabular-nums text-ink">
            {formatCount(market.baseline_players)}
          </div>
        </div>
        <div>
          <div className="text-ink-faint">Current players</div>
          <div className="mt-1 font-mono tabular-nums text-ink">
            {formatCount(market.current_players)}
          </div>
        </div>
        <div>
          <div className="text-ink-faint">Player change</div>
          <div className="mt-1 font-mono tabular-nums text-ink">
            {formatDelta(market.player_delta)}
          </div>
        </div>
        <div>
          <div className="text-ink-faint">Market growth</div>
          <div className="mt-1 font-mono tabular-nums text-ink">
            {formatGrowthRate(market.growth_rate)}
          </div>
        </div>
      </div>

      {chartRows.length > 0 ? (
        <div
          role="img"
          aria-label="Genre growth percentage-point difference from the tracked chart population"
        >
          <ResponsiveContainer width="100%" height={Math.max(200, chartRows.length * 34)}>
            <BarChart
              layout="vertical"
              data={chartRows}
              margin={{ top: 8, right: 24, bottom: 8, left: 8 }}
            >
              <CartesianGrid stroke="#23282a" vertical={false} />
              <XAxis
                type="number"
                domain={[-maxMagnitude, maxMagnitude]}
                tickFormatter={(value: number) => `${value} pp`}
                tickLine={false}
                className="tick:text-[11px] fill-ink-faint"
              />
              <YAxis
                type="category"
                dataKey="genre_l1"
                width={120}
                className="tick:text-[11px] fill-ink-faint"
              />
              <Tooltip
                formatter={(value: number) => [
                  formatPercentagePoints(value),
                  "Difference vs. market",
                ]}
              />
              <Bar dataKey="percentage_point_difference" barSize={20} radius={[0, 2, 2, 0]}>
                {chartRows.map((genre) => (
                  <Cell
                    key={genre.genre_l1}
                    fill={
                      genre.percentage_point_difference >= 0
                        ? "#4cc38a"
                        : "#ef7a6d"
                    }
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <p className="p-4 text-ink-faint">
          No percentage comparison is available for this window. Check that the
          tracked population has positive baseline players.
        </p>
      )}

      {byGenre.length === 0 ? (
        <p className="p-4 text-ink-faint">
          No genre growth data available for {LABELS[range]}.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <caption className="sr-only">
              Exact genre and tracked chart population growth values for {LABELS[range]}
            </caption>
            <thead>
              <tr className="border-b border-rule-strong text-left text-ink-faint">
                <th scope="col" className="px-2 py-2 font-medium">Genre</th>
                <th scope="col" className="px-2 py-2 text-right font-medium">Games</th>
                <th scope="col" className="px-2 py-2 text-right font-medium">Baseline players</th>
                <th scope="col" className="px-2 py-2 text-right font-medium">Current players</th>
                <th scope="col" className="px-2 py-2 text-right font-medium">Player change</th>
                <th scope="col" className="px-2 py-2 text-right font-medium">Genre growth</th>
                <th scope="col" className="px-2 py-2 text-right font-medium">Market growth</th>
                <th scope="col" className="px-2 py-2 text-right font-medium">Difference (pp)</th>
                <th scope="col" className="px-2 py-2 text-right font-medium">Relative growth</th>
              </tr>
            </thead>
            <tbody className="font-mono tabular-nums text-ink">
              {byGenre.map((genre) => (
                <tr key={genre.genre_l1} className="border-b border-rule last:border-b-0">
                  <th scope="row" className="px-2 py-2 text-left font-sans font-medium">
                    {genre.genre_l1}
                  </th>
                  <td className="px-2 py-2 text-right">{formatCount(genre.game_count)}</td>
                  <td className="px-2 py-2 text-right">{formatCount(genre.baseline_players)}</td>
                  <td className="px-2 py-2 text-right">{formatCount(genre.current_players)}</td>
                  <td className="px-2 py-2 text-right">{formatDelta(genre.player_delta)}</td>
                  <td className="px-2 py-2 text-right">{formatGrowthRate(genre.growth_rate)}</td>
                  <td className="px-2 py-2 text-right">{formatGrowthRate(genre.market_growth_rate)}</td>
                  <td className="px-2 py-2 text-right">{formatPercentagePoints(genre.percentage_point_difference)}</td>
                  <td className="px-2 py-2 text-right">{formatGrowthRate(genre.relative_growth_rate)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="text-xs text-ink-faint">
        Difference (pp) = genre growth rate minus market growth rate. Relative
        growth = the genre&apos;s growth multiplier compared with the market
        multiplier; it is a separate percentage measure.
      </p>
    </section>
  );
};
