"use client";

import { useMemo, useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from "recharts";
import { HISTORY_RANGES, type GameStatRow, type HistoryRangeKey } from "@/lib/types";
import { resolveHistoryRange } from "@/lib/queries";
import { formatCount, formatCompact, formatUtcTime, formatUtc } from "@/lib/format";
import { tokens } from "@/lib/tokens";

const CHART_HEIGHT = 260;

interface TimelinePoint {
  t: number;
  label: string;
  full: string;
  players: number;
}

/**
 * One game's player-count timeline within the selected range. A game may sit
 * in several chart categories; its rows at the same scrape pass carry the same
 * counts, so near-duplicate stamps collapse to one point per snapshot window.
 */
export function GameHistoryChart({ rows, range }: { rows: GameStatRow[]; range: HistoryRangeKey }) {
  const [showTable, setShowTable] = useState(false);

  const { points, empty } = useMemo(() => {
    // Same window the server would use for this cadence (see resolveHistoryRange).
    const { fromUtc } = resolveHistoryRange(range);
    const cutoff = Date.parse(fromUtc);
    const inRange = rows.filter((r) => new Date(r.scraped_at).getTime() >= cutoff);
    // Collapse rows that share a ~snapshot window (same minute): identical
    // counts across categories become one point.
    const byMinute = new Map<string, GameStatRow>();
    for (const r of inRange) {
      const key = r.scraped_at.slice(0, 16); // minute bucket
      const prev = byMinute.get(key);
      if (!prev || r.scraped_at > prev.scraped_at) byMinute.set(key, r);
    }
    const points: TimelinePoint[] = [...byMinute.values()]
      .sort((a, b) => a.scraped_at.localeCompare(b.scraped_at))
      .map((r) => ({
        t: new Date(r.scraped_at).getTime(),
        label: formatUtcTime(r.scraped_at),
        full: formatUtc(r.scraped_at),
        players: r.current_player_count,
      }));
    return { points, empty: points.length === 0 };
  }, [rows, range]);

  const fmtTick = (t: number) => {
    const d = new Date(t);
    const month = d.toLocaleString("en-US", { month: "short", timeZone: "UTC" });
    const day = d.getUTCDate();
    const hh = String(d.getUTCHours()).padStart(2, "0");
    return `${month} ${day} ${hh}:00`;
  };

  return (
    <figure className="mt-2 border-hairline border-rule-strong bg-paper">
      <div className="flex items-center justify-between border-b-hairline border-rule px-4 py-2">
        <figcaption className="text-data text-ink-soft">
          Player count over time — {rangeLabel(range)}
        </figcaption>
        <button
          type="button"
          onClick={() => setShowTable((v) => !v)}
          className="border-hairline border-transparent px-1.5 py-0.5 text-data font-semibold text-ink-faint hover:text-accent"
          aria-pressed={showTable}
        >
          {showTable ? "Chart" : "Table"}
        </button>
      </div>

      {empty ? (
        <div className="p-6 text-data text-ink-soft">
          No snapshots in this window. Try a wider range.
        </div>
      ) : showTable ? (
        <TableView points={points} />
      ) : (
        <div className="px-2 pb-2 pt-4" style={{ height: CHART_HEIGHT }}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={points} margin={{ top: 8, right: 12, bottom: 4, left: 8 }}>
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
              <RechartsTooltip content={<HistoryTooltip />} />
              <Line
                type="monotone"
                dataKey="players"
                stroke={tokens.colors.accent}
                strokeWidth={2}
                dot={points.length <= 40 ? { r: 3, strokeWidth: 0, fill: tokens.colors.accent } : false}
                activeDot={{ r: 4, stroke: tokens.colors.paper, strokeWidth: 2 }}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </figure>
  );
}

function HistoryTooltip(props: {
  active?: boolean;
  payload?: { payload: TimelinePoint }[];
  label?: string | number;
}) {
  const { active, payload } = props;
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0].payload;
  return (
    <div className="border-hairline border-rule-strong bg-ground px-2.5 py-1.5 font-mono text-data shadow">
      <div className="tabular-nums text-ink-faint">{point.full}</div>
      <div className="mt-0.5 flex items-baseline gap-1.5">
        <span aria-hidden className="inline-block h-0.5 w-3 bg-accent" />
        <span className="font-semibold tabular-nums text-ink">{formatCount(point.players)}</span>
        <span className="text-ink-faint">players</span>
      </div>
    </div>
  );
}

function TableView({ points }: { points: TimelinePoint[] }) {
  return (
    <div className="max-h-[320px] overflow-y-auto">
      <table className="w-full text-data">
        <thead>
          <tr className="border-b-hairline border-rule-strong text-left text-ink-faint">
            <th scope="col" className="px-4 py-1.5 font-medium">Timestamp (UTC)</th>
            <th scope="col" className="px-4 py-1.5 text-right font-medium">Players</th>
          </tr>
        </thead>
        <tbody className="font-mono tabular-nums">
          {[...points].reverse().map((p) => (
            <tr key={p.t} className="border-b-hairline border-rule last:border-b-0">
              <td className="px-4 py-1 text-ink-soft">{p.full}</td>
              <td className="px-4 py-1 text-right text-ink">{formatCount(p.players)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function rangeLabel(key: HistoryRangeKey): string {
  return HISTORY_RANGES.find((r) => r.key === key)?.label ?? key;
}
