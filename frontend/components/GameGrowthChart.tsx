"use client";

import { useState } from "react";
import { ResponsiveContainer, BarChart, Bar, Cell, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";
import { HISTORY_RANGES, type HistoryRangeKey } from "../lib/types";
import { formatCompact, formatCount, formatDelta, formatGrowthRate } from "../lib/format";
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
}

interface GameGrowthChartProps {
  range: HistoryRangeKey;
  growers: GameGrowthPoint[];
  losers: GameGrowthPoint[];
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

  if (bars.length === 0) {
    return (
      <div className="p-4 text-ink-faint">
        No growth data available for {LABELS[range]} range.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <span className="text-sm font-medium text-ink">
          Game growth — {LABELS[range]}
        </span>
        <button
          type="button"
          aria-pressed={showTable}
          onClick={() => setShowTable((value) => !value)}
          className="text-xs underline underline-offset-2 hover:text-accent"
        >
          {showTable ? "Chart" : "Table"}
        </button>
      </div>

      {showTable ? (
        <div className="overflow-x-auto">
          <table className="w-full text-data">
            <thead>
              <tr className="border-b-hairline border-rule-strong text-left text-ink-faint">
                <th scope="col" className="px-4 py-1.5 font-medium">Game</th>
                <th scope="col" className="px-4 py-1.5 text-right font-medium">Start</th>
                <th scope="col" className="px-4 py-1.5 text-right font-medium">End</th>
                <th scope="col" className="px-4 py-1.5 text-right font-medium">Change</th>
                <th scope="col" className="px-4 py-1.5 text-right font-medium">Growth</th>
              </tr>
            </thead>
            <tbody>
              {bars.map((bar) => (
                <tr key={bar.universe_id} className="border-b-hairline border-rule last:border-b-0">
                  <td title={bar.game_name} className="max-w-[24rem] truncate px-4 py-1.5 text-ink">
                    {bar.game_name}
                  </td>
                  <td className="px-4 py-1.5 text-right font-mono tabular-nums text-ink-soft">
                    {formatCount(bar.first_players)}
                  </td>
                  <td className="px-4 py-1.5 text-right font-mono tabular-nums text-ink">
                    {formatCount(bar.last_players)}
                  </td>
                  <td className="px-4 py-1.5 text-right font-mono tabular-nums text-ink">
                    {formatDelta(bar.player_delta)}
                  </td>
                  <td className="px-4 py-1.5 text-right font-mono tabular-nums text-ink">
                    {formatGrowthRate(bar.growth_rate)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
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
      )}

      <div className="text-xs text-ink-faint flex justify-between gap-4">
        <span className="text-[#4cc38a]">▲ gaining players</span>
        <span className="text-[#ef7a6d]">▼ losing players</span>
      </div>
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