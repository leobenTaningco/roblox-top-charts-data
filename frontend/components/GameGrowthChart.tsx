"use client";

import { useState } from "react";
import { ResponsiveContainer, BarChart, Bar, Cell, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";
import { HISTORY_RANGES, type HistoryRangeKey } from "../lib/types";
import { formatCompact, formatCount, formatDelta, formatGrowthRate } from "../lib/format";
import { tokens } from "../lib/tokens";
import { ChartCategoryTick } from "@/components/ChartCategoryTick";
import { ResponsiveContainer, BarChart, Bar, Cell, XAxis, YAxis, LabelList, Tooltip, CartesianGrid } from "recharts";
import { type HistoryRangeKey } from "../lib/types";
import { formatCount, formatDelta, formatGrowthRate } from "../lib/format";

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
          Game growth — {LABELS[range]}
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
                <th scope="col" className="px-4 py-2 text-right font-medium">Change</th>
                <th scope="col" className="px-4 py-2 text-right font-medium">Growth</th>
              </tr>
            </thead>
            <tbody className="font-mono tabular-nums">
              {bars.map((game) => (
                <tr
                  key={game.universe_id}
                  className="border-b-hairline border-rule last:border-b-0"
                >
                  <td className="px-4 py-2 font-sans text-ink">{game.game_name}</td>
                  <td className="px-4 py-2 font-sans text-ink-soft">{game.category}</td>
                  <td className="px-4 py-2 text-right">{formatCount(game.first_players)}</td>
                  <td className="px-4 py-2 text-right">{formatCount(game.last_players)}</td>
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
            <BarChart
              layout="vertical"
              data={bars}
              margin={CHART_MARGIN}
            >
              <CartesianGrid stroke="#23282a" vertical={false} className="stroke-ink-faint" />
              <YAxis
                type="category"
                dataKey="name"
                width={130}
                className="tick:font-medium tick:text-[11px] fill-ink-faint"
              />
              <XAxis
                type="number"
                domain={[-maxMagnitude, maxMagnitude]}
                tickLine={false}
                className="tick:text-[11px] fill-ink-faint"
              />
              <LabelList
                dataKey="name"
                position="right"
                formatter={() => ""}
                className="fill-ink-faint"
                fontSize={11}
              />
              <Tooltip
                labelFormatter={(value: any) => `${value > 0 ? "+" : ""}${value} players`}
              />
              <Bar dataKey="signed_delta" barSize={BAR_HEIGHT} radius={[0, 2, 2, 0]}>
                {bars.map((bar) => (
                  <Cell key={`cell-${bar.universe_id}`} fill={bar.fill} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>

          <div className="text-xs text-ink-faint flex justify-between gap-4">
            <span className="text-[#4cc38a]">▲ gaining players</span>
            <span className="text-[#ef7a6d]">▼ losing players</span>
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
        {formatDelta(game.player_delta)} players
      </div>
      <div className="text-ink-faint">
        {formatCount(game.first_players)} → {formatCount(game.last_players)} players ·{" "}
        {formatGrowthRate(game.growth_rate)} growth
      </div>
    </div>
  );
}