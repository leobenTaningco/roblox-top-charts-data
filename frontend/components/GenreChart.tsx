"use client";

import { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { GenreStat } from "@/lib/queries";
import { formatCompact, formatCount } from "@/lib/format";
import { tokens } from "@/lib/tokens";
import { ChartCategoryTick } from "@/components/ChartCategoryTick";

const BAR_HEIGHT = 22;
const BAR_GAP = 6;
const AXIS_BAND = 30; // x-axis tick band included in container height

interface GenreRow {
  genre: string;
  players: number;
  ratio: number | null;
  gameCount: number;
  isCurrent: boolean;
}

/**
 * The genre landscape: total players and like ratio per genre_l1 across the
 * latest snapshots, deduplicated by game. Two aligned ranked-bar charts — one
 * measure per chart, never a dual axis. Nominal categories take one hue; the
 * current game's genre is emphasized with the accent, others recede.
 */
export function GenreChart({
  genres,
  currentGenre,
  error,
}: {
  genres: GenreStat[] | null;
  currentGenre: string | null;
  error?: string | null;
}) {
  const [showTable, setShowTable] = useState(false);

  const rows: GenreRow[] = useMemo(() => {
    if (!genres) return [];
    return genres.map((g) => ({
      genre: g.genre_l1,
      players: g.total_players,
      ratio: g.avg_like_ratio,
      gameCount: g.game_count,
      isCurrent: currentGenre !== null && g.genre_l1 === currentGenre,
    }));
  }, [genres, currentGenre]);

  const chartHeight = rows.length * (BAR_HEIGHT + BAR_GAP) + AXIS_BAND;

  return (
    <figure className="mt-2 border-hairline border-rule-strong bg-paper">
      <div className="flex items-center justify-between border-b-hairline border-rule px-4 py-2">
        <figcaption className="text-data text-ink-soft">
          Total players and like ratio by genre — latest snapshots, one row per game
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

      {error ? (
        <div role="alert" className="p-6 text-data text-loss">
          Couldn&apos;t load genre data: {error}
        </div>
      ) : !genres ? (
        <div className="p-6 text-data text-ink-soft">Loading genre data…</div>
      ) : rows.length === 0 ? (
        <div className="p-6 text-data text-ink-soft">No genre data available.</div>
      ) : showTable ? (
        <GenreTable rows={rows} />
      ) : (
        <div className="grid gap-6 px-4 py-4 lg:grid-cols-2">
          <div>
            <h3 className="mb-1 text-data font-semibold text-ink-soft">Total players</h3>
            <div style={{ height: chartHeight }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={rows} layout="vertical" margin={{ top: 0, right: 48, bottom: 0, left: 0 }}>
                  <CartesianGrid stroke={tokens.colors.rule} horizontal={false} />
                  <XAxis
                    type="number"
                    tickFormatter={(v: number) => formatCompact(v)}
                    stroke={tokens.colors.ruleStrong}
                    tick={{ fill: tokens.colors.inkFaint, fontSize: 11 }}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="genre"
                    width={130}
                    stroke={tokens.colors.ruleStrong}
                    tick={<ChartCategoryTick />}
                    tickLine={false}
                  />
                  <RechartsTooltip content={<GenreTooltip kind="players" />} cursor={{ fill: tokens.colors.paperDeep }} />
                  <Bar dataKey="players" barSize={BAR_HEIGHT} radius={[0, 2, 2, 0]}>
                    {rows.map((r) => (
                      <Cell
                        key={r.genre}
                        fill={r.isCurrent ? tokens.colors.accent : tokens.colors.inkFaint}
                      />
                    ))}
                    <LabelList
                      dataKey="players"
                      position="right"
                      formatter={(v: number) => formatCompact(v)}
                      className="fill-ink-faint"
                      fontSize={11}
                    />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
          <div>
            <h3 className="mb-1 text-data font-semibold text-ink-soft">Like ratio</h3>
            <div style={{ height: chartHeight }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={rows} layout="vertical" margin={{ top: 0, right: 48, bottom: 0, left: 0 }}>
                  <CartesianGrid stroke={tokens.colors.rule} horizontal={false} />
                  <XAxis
                    type="number"
                    domain={[0, 100]}
                    tickFormatter={(v: number) => `${v}%`}
                    stroke={tokens.colors.ruleStrong}
                    tick={{ fill: tokens.colors.inkFaint, fontSize: 11 }}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="genre"
                    width={130}
                    hide
                  />
                  <RechartsTooltip content={<GenreTooltip kind="ratio" />} cursor={{ fill: tokens.colors.paperDeep }} />
                  <Bar dataKey="ratio" barSize={BAR_HEIGHT} radius={[0, 2, 2, 0]}>
                    {rows.map((r) => (
                      <Cell
                        key={r.genre}
                        fill={r.isCurrent ? tokens.colors.accent : tokens.colors.inkFaint}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}
    </figure>
  );
}

function GenreTooltip(props: { active?: boolean; payload?: { payload: GenreRow }[]; kind: "players" | "ratio" }) {
  const { active, payload, kind } = props;
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0].payload;
  return (
    <div className="border-hairline border-rule-strong bg-ground px-2.5 py-1.5 font-mono text-data shadow">
      <div className="text-ink-soft">{row.genre}</div>
      {kind === "players" ? (
        <div className="mt-0.5 font-semibold tabular-nums text-ink">
          {formatCount(row.players)}{" "}
          <span className="font-normal text-ink-faint">
            players · {row.gameCount} game{row.gameCount === 1 ? "" : "s"}
          </span>
        </div>
      ) : (
        <div className="mt-0.5 font-semibold tabular-nums text-ink">
          {row.ratio === null ? "—" : `${row.ratio}%`}{" "}
          <span className="font-normal text-ink-faint">like ratio</span>
        </div>
      )}
    </div>
  );
}

function GenreTable({ rows }: { rows: GenreRow[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-data">
        <thead>
          <tr className="border-b-hairline border-rule-strong text-left text-ink-faint">
            <th scope="col" className="px-4 py-1.5 font-medium">Genre</th>
            <th scope="col" className="px-4 py-1.5 text-right font-medium">Total players</th>
            <th scope="col" className="px-4 py-1.5 text-right font-medium">Games</th>
            <th scope="col" className="px-4 py-1.5 text-right font-medium">Like ratio</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr
              key={r.genre}
              className={`border-b-hairline border-rule last:border-b-0 ${r.isCurrent ? "bg-paper-deep" : ""}`}
            >
              <td
                title={r.genre}
                className={`px-4 py-1.5 ${r.isCurrent ? "font-semibold text-accent" : "text-ink"}`}
              >
                {r.genre}
                {r.isCurrent && <span className="ml-2 text-ink-faint">(this game’s genre)</span>}
              </td>
              <td className="px-4 py-1.5 text-right font-mono tabular-nums text-ink">{formatCount(r.players)}</td>
              <td className="px-4 py-1.5 text-right font-mono tabular-nums text-ink-soft">{r.gameCount}</td>
              <td className="px-4 py-1.5 text-right font-mono tabular-nums text-ink">
                {r.ratio === null ? "—" : `${r.ratio}%`}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
