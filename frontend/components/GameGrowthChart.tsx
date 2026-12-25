"use client";

import { ResponsiveContainer, BarChart, Bar, Cell, XAxis, YAxis, LabelList, Tooltip, CartesianGrid } from "recharts";
import { HISTORY_RANGES, type HistoryRangeKey } from "../lib/types";
import { formatGrowthRate } from "../lib/format";
import { CATEGORY_HUES } from "../lib/tokens";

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
  // Combine growers (positive delta) and losers (negative delta) into one diverging set.
  const bars = [
    ...growers.map((g) => ({
      ...g,
      name: `${g.game_name}`,
      signed_delta: g.player_delta,
      fill: "#4cc38a", // gain green
    })),
    ...losers.map((g) => ({
      ...g,
      name: `${g.game_name}`,
      signed_delta: g.player_delta,
      fill: "#ef7a6d", // loss red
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
          aria-pressed={false}
          onClick={() => {}}
          className="text-xs underline underline-offset-2 hover:text-accent"
        >
          Toggle table
        </button>
      </div>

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
            {bars.map((bar, index) => (
              <Cell key={`cell-${bar.game_name}`} fill={bar.fill} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>

      <div className="text-xs text-ink-faint flex justify-between gap-4">
        <span className="text-[#4cc38a]">▲ gaining players</span>
        <span className="text-[#ef7a6d]">▼ losing players</span>
      </div>
    </div>
  );
};