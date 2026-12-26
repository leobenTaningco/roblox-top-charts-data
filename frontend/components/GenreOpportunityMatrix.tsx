"use client";

import { useEffect, useState } from "react";
import {
  CartesianGrid,
  Cell,
  Label,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
  ZAxis,
} from "recharts";
import {
  getGenreOpportunityMatrix,
  type GenreOpportunity,
  type GenreOpportunityMatrix as GenreOpportunityMatrixData,
} from "@/lib/queries";
import { formatCompact, formatCount, formatUtc } from "@/lib/format";
import { HISTORY_RANGES, type HistoryRangeKey } from "@/lib/types";
import { tokens } from "@/lib/tokens";

const GROWTH_COLORS = {
  positive: tokens.colors.gain,
  negative: tokens.colors.loss,
  neutral: tokens.colors.inkFaint,
};

const GROWTH_STATUS_LABELS: Record<GenreOpportunity["growth_status"], string> = {
  available: "",
  "no-baseline": "No shared baseline snapshot",
  "no-interval": "No interval between snapshots",
  "small-sample": "Fewer than 5 paired games",
  "zero-market-baseline": "Tracked-market baseline is zero",
  "zero-genre-baseline": "Genre baseline is zero",
};

export function GenreOpportunityMatrix() {
  const [range, setRange] = useState<HistoryRangeKey>("3d");
  const [matrix, setMatrix] = useState<GenreOpportunityMatrixData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    const hours = HISTORY_RANGES.find((item) => item.key === range)?.hours ?? 72;
    const toUtc = new Date().toISOString();
    const fromUtc = new Date(Date.now() - hours * 3_600_000).toISOString();

    getGenreOpportunityMatrix(fromUtc, toUtc)
      .then((result) => {
        if (!cancelled) setMatrix(result);
      })
      .catch((err: Error) => {
        if (!cancelled) setError(err.message ?? "Unknown error");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [range]);

  const rangeLabel = HISTORY_RANGES.find((item) => item.key === range)?.label ?? range;

  return (
    <section className="space-y-4">
      <div
        role="radiogroup"
        aria-label="Comparison range"
        className="inline-flex gap-1 border border-rule bg-paper p-1"
      >
        {HISTORY_RANGES.map((item) => (
          <button
            key={item.key}
            type="button"
            role="radio"
            aria-checked={range === item.key}
            onClick={() => setRange(item.key)}
            className={`border px-3 py-1.5 text-data transition-colors ${
              range === item.key
                ? "border-rule-strong bg-paper-deep font-semibold text-ink"
                : "border-transparent text-ink-faint hover:text-ink"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="border border-hairline border-rule-strong bg-paper">
        <header className="border-b border-hairline border-rule px-4 py-3">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-ink">
            Genre demand, competition, and relative growth
          </h2>
          <p className="mt-1 text-data text-ink-faint">
            Each bubble is one genre. X: distinct tracked games. Y: total concurrent players.
            Bubble size: median concurrent players per game.
          </p>
          <p className="mt-1 text-xs leading-relaxed text-ink-faint">
            The four chart categories are combined at one timestamp shared by all categories.
            A game listed in multiple categories counts once per snapshot; its row with the
            highest player count is used (fixed category order breaks ties). Growth compares
            games present at both selected snapshots and shows the genre growth rate minus
            paired tracked-market growth; genres with fewer than five paired games have no
            growth color. Zero-player games remain in the count and median.
          </p>
        </header>

        {loading ? (
          <p className="p-6 text-data text-ink-soft">Loading opportunity matrix…</p>
        ) : error ? (
          <p className="p-6 text-data text-loss">
            Couldn&apos;t load the opportunity matrix: {error}
          </p>
        ) : !matrix || matrix.genres.length === 0 ? (
          <p className="p-6 text-data text-ink-soft">
            No shared category snapshot is available for this range.
          </p>
        ) : (
          <>
            <div className="px-2 pt-4">
              <ResponsiveContainer width="100%" height={440}>
                <ScatterChart margin={{ top: 16, right: 28, bottom: 38, left: 38 }}>
                  <CartesianGrid stroke={tokens.colors.rule} />
                  <XAxis
                    type="number"
                    dataKey="game_count"
                    name="Distinct tracked games"
                    allowDecimals={false}
                    tick={{ fill: tokens.colors.inkFaint, fontSize: 11 }}
                    stroke={tokens.colors.ruleStrong}
                  >
                    <Label
                      value="Distinct tracked games per genre (universe IDs)"
                      position="insideBottom"
                      offset={-24}
                      fill={tokens.colors.inkSoft}
                      fontSize={12}
                    />
                  </XAxis>
                  <YAxis
                    type="number"
                    dataKey="total_players"
                    name="Total concurrent players"
                    tickFormatter={(value: number) => formatCompact(value)}
                    tick={{ fill: tokens.colors.inkFaint, fontSize: 11 }}
                    stroke={tokens.colors.ruleStrong}
                  >
                    <Label
                      value="Total concurrent players per genre"
                      angle={-90}
                      position="insideLeft"
                      offset={-20}
                      fill={tokens.colors.inkSoft}
                      fontSize={12}
                    />
                  </YAxis>
                  <ZAxis dataKey="median_players" range={[60, 360]} name="Median players per game" />
                  <RechartsTooltip
                    cursor={{ strokeDasharray: "3 3" }}
                    content={<OpportunityTooltip />}
                  />
                  <Scatter data={matrix.genres}>
                    {matrix.genres.map((genre) => (
                      <Cell key={genre.genre} fill={growthColor(genre)} fillOpacity={0.78} />
                    ))}
                  </Scatter>
                </ScatterChart>
              </ResponsiveContainer>
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-hairline border-rule px-4 py-3 text-xs text-ink-soft">
              <span className="font-medium text-ink">Relative growth color:</span>
              <span className="inline-flex items-center gap-1.5">
                <ColorDot color={GROWTH_COLORS.positive} /> Faster than paired tracked market
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ColorDot color={GROWTH_COLORS.negative} /> Slower than paired tracked market
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ColorDot color={GROWTH_COLORS.neutral} /> Even or unavailable
              </span>
            </div>

            <div className="overflow-x-auto border-t border-hairline border-rule">
              <table className="w-full text-data">
                <thead>
                  <tr className="border-b border-hairline border-rule-strong text-left text-ink-faint">
                    <th scope="col" className="px-4 py-2 font-medium">Genre</th>
                    <th scope="col" className="px-4 py-2 text-right font-medium">Tracked games</th>
                    <th scope="col" className="px-4 py-2 text-right font-medium">Total concurrent players</th>
                    <th scope="col" className="px-4 py-2 text-right font-medium">Median players / game</th>
                    <th scope="col" className="px-4 py-2 text-right font-medium">Relative growth</th>
                    <th scope="col" className="px-4 py-2 text-right font-medium">Paired games</th>
                  </tr>
                </thead>
                <tbody className="font-mono tabular-nums">
                  {matrix.genres.map((genre) => (
                    <tr key={genre.genre} className="border-b border-hairline border-rule last:border-b-0">
                      <td className="px-4 py-2 font-medium text-ink">{genre.genre}</td>
                      <td className="px-4 py-2 text-right text-ink">{formatCount(genre.game_count)}</td>
                      <td className="px-4 py-2 text-right text-ink">{formatCount(genre.total_players)}</td>
                      <td className="px-4 py-2 text-right text-ink">{formatCount(genre.median_players)}</td>
                      <td className="px-4 py-2 text-right" style={{ color: growthColor(genre) }}>
                        {formatRelativeGrowth(genre)}
                      </td>
                      <td className="px-4 py-2 text-right text-ink-soft">
                        {formatCount(genre.paired_game_count)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <p className="border-t border-hairline border-rule px-4 py-2 text-xs text-ink-faint">
              {`Current shared snapshot: ${matrix.current_at ? formatUtc(matrix.current_at) : "unavailable"}`}
              {` · ${rangeLabel} comparison baseline: ${matrix.baseline_at ? formatUtc(matrix.baseline_at) : "unavailable"}`}
            </p>
          </>
        )}
      </div>

      <p className="border border-hairline border-rule bg-paper px-4 py-3 text-data leading-relaxed text-ink-faint">
        This is a sample of games tracked in Roblox&apos;s four public chart categories, not the
        full Roblox market or all games in each genre. Player counts are concurrent snapshots.
        Growth compares only games present in both selected snapshots; color is withheld for
        fewer than five paired games. These measures are exploratory and do not establish
        commercial viability.
      </p>
    </section>
  );
}

function OpportunityTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload: GenreOpportunity }>;
}) {
  if (!active || !payload?.length) return null;
  const genre = payload[0].payload;

  return (
    <div className="border-hairline border-rule-strong bg-ground px-3 py-2 font-mono text-data shadow">
      <div className="font-semibold text-ink">{genre.genre}</div>
      <div className="mt-1 text-ink-soft">Tracked games: {formatCount(genre.game_count)}</div>
      <div className="text-ink-soft">Total concurrent players: {formatCount(genre.total_players)}</div>
      <div className="text-ink-soft">Median players per game: {formatCount(genre.median_players)}</div>
      <div className="text-ink-soft">Paired games: {formatCount(genre.paired_game_count)}</div>
      <div className="text-ink-soft">Relative growth: {formatRelativeGrowth(genre)}</div>
    </div>
  );
}

function growthColor(genre: GenreOpportunity): string {
  if (genre.relative_growth_pp === null || genre.relative_growth_pp === 0) return GROWTH_COLORS.neutral;
  return genre.relative_growth_pp > 0 ? GROWTH_COLORS.positive : GROWTH_COLORS.negative;
}

function formatRelativeGrowth(genre: GenreOpportunity): string {
  return genre.relative_growth_pp === null
    ? GROWTH_STATUS_LABELS[genre.growth_status]
    : `${genre.relative_growth_pp > 0 ? "+" : ""}${genre.relative_growth_pp.toFixed(1)} pp`;
}

function ColorDot({ color }: { color: string }) {
  return (
    <span
      aria-hidden
      className="inline-block h-2.5 w-2.5 rounded-full"
      style={{ backgroundColor: color }}
    />
  );
}
