"use client";

import { useState } from "react";
import { ResponsiveContainer, BarChart, Bar, Cell, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";
import { type HistoryRangeKey } from "../lib/types";
import { formatCompact, formatCount, formatDelta, formatGrowthRate } from "../lib/format";
import { tokens } from "../lib/tokens";
import { ChartCategoryTick } from "@/components/ChartCategoryTick";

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
  const [showTable, setShowTable] = useState(false);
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
                <th scope="col" className="px-4 py-1.5 font-medium">Genre</th>
                <th scope="col" className="px-4 py-1.5 text-right font-medium">Player change</th>
                <th scope="col" className="px-4 py-1.5 text-right font-medium">Games</th>
                <th scope="col" className="px-4 py-1.5 text-right font-medium">Avg. growth</th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((entry) => (
                <tr key={entry.genre_l1} className="border-b-hairline border-rule last:border-b-0">
                  <td title={entry.genre_l1} className="px-4 py-1.5 text-ink">{entry.genre_l1}</td>
                  <td className="px-4 py-1.5 text-right font-mono tabular-nums text-ink">
                    {formatDelta(entry.total_delta)}
                  </td>
                  <td className="px-4 py-1.5 text-right font-mono tabular-nums text-ink-soft">
                    {formatCount(entry.game_count)}
                  </td>
                  <td className="px-4 py-1.5 text-right font-mono tabular-nums text-ink">
                    {formatGrowthRate(entry.avg_growth_rate)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <ResponsiveContainer width="100%" height={chartHeight}>
          <BarChart layout="vertical" data={sorted} margin={CHART_MARGIN}>
            <CartesianGrid stroke={tokens.colors.rule} vertical={false} />
            <YAxis
              type="category"
              dataKey="genre_l1"
              width={130}
              tick={<ChartCategoryTick />}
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
            <Tooltip content={<GenreGrowthTooltip />} cursor={{ fill: tokens.colors.paperDeep }} />
            <Bar dataKey="total_delta" barSize={BAR_HEIGHT} radius={[0, 2, 2, 0]}>
              {sorted.map((entry) => (
                <Cell
                  key={`cell-${entry.genre_l1}`}
                  fill={entry.total_delta >= 0 ? tokens.colors.gain : tokens.colors.loss}
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      )}

      <div className="text-xs text-ink-faint flex justify-between gap-4">
        <span className="text-[#4cc38a]">▲ gain</span>
        <span className="text-[#ef7a6d]">▼ loss</span>
      </div>
    </div>
  );
};

function GenreGrowthTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: { payload: GenreGrowthPoint }[];
}) {
  const entry = payload?.[0]?.payload;
  if (!active || !entry) return null;
  return (
    <div className="border-hairline border-rule-strong bg-ground px-2.5 py-1.5 font-mono text-data shadow">
      <div className="text-ink-soft">{entry.genre_l1}</div>
      <div className="mt-0.5 font-semibold tabular-nums text-ink">
        {formatDelta(entry.total_delta)} players
      </div>
      <div className="text-ink-faint">
        {formatCount(entry.game_count)} games · {formatGrowthRate(entry.avg_growth_rate)} avg. growth
      </div>
    </div>
  );
}