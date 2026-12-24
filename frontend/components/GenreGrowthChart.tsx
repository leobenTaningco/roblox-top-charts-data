"use client";

import { ResponsiveContainer, BarChart, Bar, Cell, XAxis, YAxis, LabelList, Tooltip, CartesianGrid } from "recharts";
import { HISTORY_RANGES, type HistoryRangeKey } from "../lib/types";
import { formatGrowthRate } from "../lib/format";
import { CATEGORY_HUES } from "../lib/tokens";

const BAR_HEIGHT = 22;
const BAR_GAP = 6;
const AXIS_BAND = 40;
const CHART_MARGIN = { top: 16, right: 48, bottom: 16, left: 60 };

export interface GenreGrowthPoint {
  genre_l1: string;
  total_delta: number;
  game_count: number;
  avg_growth_rate: number | null;
}

interface GenreGrowthChartProps {
  range: HistoryRangeKey;
  byGenre: GenreGrowthPoint[];
}

const LABELS: Record<HistoryRangeKey, string> = {
  "3h": "3 hours",
  "1d": "Daily",
  "3d": "3 days",
  "1w": "Weekly",
  "1mo": "Monthly",
};

export const GenreGrowthChartContainer: React.FC<GenreGrowthChartProps> = ({
  range,
  byGenre,
}) => {
  // Sort by total_delta desc so biggest movers come first.
  const sorted = [...byGenre].sort((a, b) => b.total_delta - a.total_delta);

  const maxMagnitude = Math.max(...sorted.map((g) => Math.abs(g.total_delta)), 1);
  const chartHeight = sorted.length > 0 ? sorted.length * (BAR_HEIGHT + BAR_GAP) + AXIS_BAND : 200;

  if (sorted.length === 0) {
    return (
      <div className="p-4 text-ink-faint">
        No genre growth data available for {LABELS[range]} range.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <span className="text-sm font-medium text-ink">
          Genre growth — {LABELS[range]}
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
          data={sorted}
          margin={CHART_MARGIN}
        >
          <CartesianGrid stroke="#23282a" vertical={false} className="stroke-ink-faint" />
          <YAxis
            type="category"
            dataKey="genre_l1"
            width={130}
            className="tick:text-[11px] fill-ink-faint"
          />
          <XAxis
            type="number"
            domain={[-maxMagnitude, maxMagnitude]}
            tickLine={false}
            className="tick:text-[11px] fill-ink-faint"
          />
          <LabelList
            dataKey="genre_l1"
            position="right"
            formatter={() => ""}
            className="fill-ink-faint"
            fontSize={11}
          />
          <Tooltip
            labelFormatter={(value: any) => `${value > 0 ? "+" : ""}${value} players`}
          />
          <Bar
            dataKey="total_delta"
            barSize={BAR_HEIGHT}
            radius={[0, 2, 2, 0]}
          >
            {sorted.map((entry, index) => (
              <Cell
                key={`cell-${entry.genre_l1}`}
                fill={entry.total_delta >= 0 ? "#4cc38a" : "#ef7a6d"}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>

      <div className="text-xs text-ink-faint flex justify-between gap-4">
        <span className="text-[#4cc38a]">▲ gain</span>
        <span className="text-[#ef7a6d]">▼ loss</span>
      </div>
    </div>
  );
};