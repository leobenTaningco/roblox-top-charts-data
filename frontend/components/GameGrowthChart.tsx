"use client";

import { useState } from "react";
import Link from "next/link";
import { ResponsiveContainer, BarChart, Bar, Cell, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";
import { type HistoryRangeKey } from "../lib/types";
import { formatCompact, formatCount, formatDelta, formatGrowthRate, formatUtcTime } from "../lib/format";
import { tokens } from "../lib/tokens";
import { ChartCategoryTick } from "@/components/ChartCategoryTick";

const BAR_HEIGHT = 22;
const BAR_GAP = 6;
const AXIS_BAND = 40;
const CHART_MARGIN = { top: 16, right: 48, bottom: 16, left: 60 };

export interface GameGrowthPoint {
  universe_id: number;
  game_name: string;
  category: string;
  first_players: number;
  last_players: number;
  player_delta: number;
  growth_rate: number | null;
  first_scraped_at: string;
  last_scraped_at: string;
}

interface GameGrowthChartProps {
  range: HistoryRangeKey;
  growers: GameGrowthPoint[];
  losers: GameGrowthPoint[];
  isLoading: boolean;
}

const LABELS: Record<HistoryRangeKey, string> = {
  "3h": "3 hours",
  "1d": "Daily",
  "3d": "3 days",
  "1w": "Weekly",
  "1mo": "Monthly",
};

export const GameGrowthChartContainer: React.FC<GameGrowthChartProps> = ({
  range,
  growers,
  losers,
  isLoading,
}) => {
  const [showTable, setShowTable] = useState(false);
  // Combine growers (positive delta) and losers (negative delta) into one diverging set.
  const bars = [
    ...growers.map((g) => ({
      ...g,
      name: `${g.game_name}`,
      signed_delta: g.player_delta,
      fill: tokens.colors.gain,
    })),
    ...losers.map((g) => ({
      ...g,
      name: `${g.game_name}`,
      signed_delta: g.player_delta,
      fill: tokens.colors.loss,
    })),
  ];

  const maxMagnitude = Math.max(...bars.map((b) => Math.abs(b.signed_delta)), 1);
  const chartHeight = bars.length > 0 ? bars.length * (BAR_HEIGHT + BAR_GAP) + AXIS_BAND : 200;

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <span className="text-sm font-medium text-ink">
          Observed player-count change — {LABELS[range]}
        </span>
        <button
          type="button"
          aria-pressed={showTable}
          onClick={() => setShowTable((current) => !current)}
          className="text-xs underline underline-offset-2 hover:text-accent"
        >
          {showTable ? "Show chart" : "Show table"}
        </button>
      </div>

      {isLoading ? (
        <div aria-live="polite" className="p-4 text-ink-faint">
          Loading growth data…
        </div>
      ) : bars.length === 0 ? (
        <div className="p-4 text-ink-faint">
          No growth data available for {LABELS[range]} range.
        </div>
      ) : showTable ? (
        <div className="overflow-x-auto">
          <table className="w-full text-data">
            <thead>
              <tr className="border-b-hairline border-rule-strong text-left text-ink-faint">
                <th scope="col" className="px-4 py-2 font-medium">Game</th>
                <th scope="col" className="px-4 py-2 font-medium">Chart</th>
                <th scope="col" className="px-4 py-2 text-right font-medium">Beginning</th>
                <th scope="col" className="px-4 py-2 text-right font-medium">End</th>
                <th scope="col" className="px-4 py-2 text-right font-medium">First observed (UTC)</th>
                <th scope="col" className="px-4 py-2 text-right font-medium">Last observed (UTC)</th>
                <th scope="col" className="px-4 py-2 text-right font-medium">Observed interval</th>
                <th scope="col" className="px-4 py-2 text-right font-medium">Player-count change</th>
                <th scope="col" className="px-4 py-2 text-right font-medium">Growth</th>
              </tr>
            </thead>
            <tbody className="font-mono tabular-nums">
              {bars.map((game) => (
                <tr
                  key={game.universe_id}
                  className="border-b-hairline border-rule last:border-b-0"
                >
                  <td className="px-4 py-2 font-sans text-ink">
                    <Link
                      href={`/games/${game.universe_id}`}
                      className="text-ink no-underline hover:text-accent hover:underline"
                    >
                      {game.game_name}
                    </Link>
                  </td>
                  <td className="px-4 py-2 font-sans text-ink-soft">{game.category}</td>
                  <td className="px-4 py-2 text-right">{formatCount(game.first_players)}</td>
                  <td className="px-4 py-2 text-right">{formatCount(game.last_players)}</td>
                  <td className="px-4 py-2 text-right">{formatUtcTime(game.first_scraped_at)} UTC</td>
                  <td className="px-4 py-2 text-right">{formatUtcTime(game.last_scraped_at)} UTC</td>
                  <td className="px-4 py-2 text-right text-ink-soft">
                    {formatObservedInterval(game.first_scraped_at, game.last_scraped_at)}
                  </td>
                  <td className={`px-4 py-2 text-right ${game.player_delta > 0 ? "text-gain" : "text-loss"}`}>
                    {game.player_delta > 0 ? "Gain " : "Loss "}{formatDelta(game.player_delta)}
                  </td>
                  <td className={`px-4 py-2 text-right ${game.growth_rate !== null && game.growth_rate > 0 ? "text-gain" : "text-loss"}`}>
                    {formatGrowthRate(game.growth_rate)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <>
          <ResponsiveContainer width="100%" height={chartHeight}>
            <BarChart layout="vertical" data={bars} margin={CHART_MARGIN}>
              <CartesianGrid stroke={tokens.colors.rule} vertical={false} />
              <YAxis
                type="category"
                dataKey="name"
                width={130}
                tick={<ChartCategoryTick maxLength={18} />}
                tickLine={false}
                axisLine={{ stroke: tokens.colors.ruleStrong }}
              />
              <XAxis
                type="number"
                domain={[-maxMagnitude, maxMagnitude]}
                tickFormatter={(value: number) => formatCompact(value)}
                tick={{ fill: tokens.colors.inkFaint, fontSize: 11 }}
                tickLine={false}
                axisLine={{ stroke: tokens.colors.ruleStrong }}
              />
              <Tooltip content={<GameGrowthTooltip />} cursor={{ fill: tokens.colors.paperDeep }} />
              <Bar dataKey="signed_delta" barSize={BAR_HEIGHT} radius={[0, 2, 2, 0]}>
                {bars.map((bar) => (
                  <Cell key={`cell-${bar.universe_id}`} fill={bar.fill} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>

          <div className="text-xs text-ink-faint flex justify-between gap-4">
            <span className="text-gain">▲ gaining players</span>
            <span className="text-loss">▼ losing players</span>
          </div>
        </>
      )}
    </div>
  );
};

function GameGrowthTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: { payload: GameGrowthPoint }[];
}) {
  const game = payload?.[0]?.payload;
  if (!active || !game) return null;
  return (
    <div className="border-hairline border-rule-strong bg-ground px-2.5 py-1.5 font-mono text-data shadow">
      <div className="max-w-xs text-ink-soft">{game.game_name}</div>
      <div className="mt-0.5 font-semibold tabular-nums text-ink">
        Player change: {formatDelta(game.player_delta)} players
      </div>
      <div className="text-ink-faint">
        Beginning: {formatCount(game.first_players)} players · End: {formatCount(game.last_players)} players
      </div>
      <div className="text-ink-faint">
        Observed: {formatUtcTime(game.first_scraped_at)} UTC → {formatUtcTime(game.last_scraped_at)} UTC
      </div>
      <div className="text-ink-faint">
        Growth rate: {formatGrowthRate(game.growth_rate)}
      </div>
    </div>
  );
}

function formatObservedInterval(firstTimestamp: string, lastTimestamp: string): string {
  const milliseconds = Date.parse(lastTimestamp) - Date.parse(firstTimestamp);
  if (!Number.isFinite(milliseconds) || milliseconds <= 0) return "Same observation";
  const totalMinutes = Math.round(milliseconds / 60_000);
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;
  const parts = [
    days > 0 ? `${days}d` : null,
    hours > 0 ? `${hours}h` : null,
    minutes > 0 ? `${minutes}m` : null,
  ].filter(Boolean);
  return parts.join(" ");
}