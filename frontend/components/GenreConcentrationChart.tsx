"use client";

import { useEffect, useMemo, useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  getGenreConcentrationTrend,
  resolveHistoryRange,
  type GenreConcentrationPoint,
} from "@/lib/queries";
import { formatCompact, formatCount, formatGenreAxisDate, formatUtc } from "@/lib/format";
import { HISTORY_RANGES, type HistoryRangeKey } from "@/lib/types";
import { GENRE_HUES, tokens } from "@/lib/tokens";

interface ConcentrationChartDatum {
  t: number;
  label: string;
  hhi: number | null;
  game_count: number;
  total_players: number;
}

export function GenreConcentrationChart() {
  const [range, setRange] = useState<HistoryRangeKey>("1w");
  const [points, setPoints] = useState<GenreConcentrationPoint[] | null>(null);
  const [selectedGenre, setSelectedGenre] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setPoints(null);
    setError(null);
    const { fromUtc, toUtc } = resolveHistoryRange(range);
    getGenreConcentrationTrend(fromUtc, toUtc)
      .then((result) => {
        if (!cancelled) setPoints(result);
      })
      .catch((err: Error) => {
        if (!cancelled) setError(err.message ?? "Unknown error");
      });
    return () => {
      cancelled = true;
    };
  }, [range]);

  const genres = useMemo(
    () => [...new Set((points ?? []).map((point) => point.genre_l1))].sort(),
    [points],
  );
  const activeGenre = genres.includes(selectedGenre) ? selectedGenre : (genres[0] ?? "");
  const chartData = useMemo(
    () =>
      (points ?? [])
        .filter((point) => point.genre_l1 === activeGenre)
        .map((point) => ({
          t: Date.parse(point.scraped_at),
          label: formatUtc(point.scraped_at),
          hhi: point.hhi,
          game_count: point.game_count,
          total_players: point.total_players,
        })),
    [activeGenre, points],
  );
  const latest = chartData[chartData.length - 1];

  return (
    <section
      aria-labelledby="genre-concentration-heading"
      className="border border-hairline border-rule-strong bg-paper p-4"
    >
      <h2 id="genre-concentration-heading" className="text-data font-semibold text-ink">
        Tracked-sample market concentration by genre
      </h2>
      <p className="mt-1 text-xs text-ink-faint">
        HHI = sum of each tracked game&apos;s squared player share × 10,000. Higher values mean
        players are concentrated in fewer tracked games: 5,000 is equivalent to two equal-sized
        games; 10,000 means one game accounts for all tracked players. This is not a measure of
        concentration across all Roblox games: chart coverage is partial and can vary by scrape.
        Zero-player games count in the sample but contribute zero; HHI is undefined when tracked
        players total zero.
      </p>

      <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
        <label className="flex items-center gap-2 text-xs text-ink-soft">
          Genre
          <select
            aria-label="Genre for concentration chart"
            className="border border-rule-strong bg-ground px-2 py-1 text-data text-ink"
            disabled={genres.length === 0}
            value={activeGenre}
            onChange={(event) => setSelectedGenre(event.target.value)}
          >
            {genres.map((genre) => (
              <option key={genre} value={genre}>{genre}</option>
            ))}
          </select>
        </label>

        <div role="radiogroup" aria-label="Concentration history range" className="inline-flex gap-1">
          {HISTORY_RANGES.map((item) => {
            const active = range === item.key;
            return (
              <button
                key={item.key}
                role="radio"
                aria-checked={active}
                type="button"
                onClick={() => setRange(item.key)}
                className={`border px-2 py-1 text-xs transition-colors ${
                  active
                    ? "border-rule-strong bg-paper-deep font-semibold text-ink"
                    : "border-transparent text-ink-faint hover:text-ink"
                }`}
              >
                {item.key === "3h" ? "3 hours" : item.key === "1d" ? "Daily" : item.key === "3d" ? "3 days" : item.key === "1w" ? "Weekly" : "Monthly"}
              </button>
            );
          })}
        </div>
      </div>

      {error ? (
        <p className="mt-3 p-4 text-data text-loss">
          Couldn&apos;t load genre concentration: {error}
        </p>
      ) : points === null ? (
        <p className="mt-3 p-4 text-data text-ink-soft">Loading genre concentration…</p>
      ) : chartData.length === 0 ? (
        <p className="mt-3 p-4 text-data text-ink-soft">
          No genre concentration data in this range.
        </p>
      ) : chartData.every((point) => point.hhi === null) ? (
        <p className="mt-3 p-4 text-data text-ink-soft">
          This genre has no tracked players in the selected range, so HHI cannot be calculated.
        </p>
      ) : (
        <>
          <ResponsiveContainer width="100%" height={300}>
            <LineChart data={chartData} margin={{ top: 12, right: 16, bottom: 4, left: 8 }}>
              <CartesianGrid stroke={tokens.colors.rule} vertical={false} />
              <XAxis
                dataKey="t"
                type="number"
                scale="time"
                domain={["dataMin", "dataMax"]}
                ticks={chartData.map((point) => point.t)}
                interval="preserveStartEnd"
                tickFormatter={(value: number) => formatConcentrationAxisDate(value, range)}
                tickCount={range === "3h" ? 6 : range === "1d" || range === "3d" || range === "1w" ? 7 : 5}
                minTickGap={24}
                stroke={tokens.colors.ruleStrong}
                tick={{ fill: tokens.colors.inkFaint, fontSize: 11 }}
                tickLine={false}
              />
              <YAxis
                width={64}
                domain={[0, 10_000]}
                tickFormatter={(value: number) => formatCompact(value)}
                stroke={tokens.colors.ruleStrong}
                tick={{ fill: tokens.colors.inkFaint, fontSize: 11 }}
                tickLine={false}
              />
              <RechartsTooltip content={<ConcentrationTooltip />} />
              <Line
                type="linear"
                dataKey="hhi"
                name="HHI"
                stroke={GENRE_HUES[0]}
                strokeWidth={2}
                dot={false}
                activeDot={{ r: 5, stroke: tokens.colors.paper, strokeWidth: 2 }}
                connectNulls={false}
              />
            </LineChart>
          </ResponsiveContainer>
          {latest && (
            <p className="border-t border-hairline border-rule pt-2 text-xs text-ink-faint">
              Latest snapshot: {latest.label} · HHI: {formatHhi(latest.hhi)} ·{" "}
              {formatCount(latest.game_count)} tracked games ·{" "}
              {formatCount(latest.total_players)} tracked players
            </p>
          )}
        </>
      )}
    </section>
  );
}

function ConcentrationTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload?: ConcentrationChartDatum }>;
}) {
  const point = payload?.[0]?.payload;
  if (!active || !point) return null;

  return (
    <div className="border-hairline border-rule-strong bg-ground px-2.5 py-1.5 font-mono text-data shadow">
      <div className="text-ink-soft">{point.label}</div>
      <div className="mt-0.5 text-ink">HHI: {formatHhi(point.hhi)}</div>
      <div className="text-ink-faint">{formatCount(point.game_count)} tracked games</div>
      <div className="text-ink-faint">{formatCount(point.total_players)} tracked players</div>
    </div>
  );
}

function formatHhi(value: number | null): string {
  return value === null
    ? "Unavailable"
    : value.toLocaleString("en-US", { maximumFractionDigits: 10 });
}

function formatConcentrationAxisDate(timestamp: number, range: HistoryRangeKey): string {
  const date = new Date(timestamp);
  if (range === "3h") {
    return date.toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      timeZone: "UTC",
    });
  }
  if (range === "1d") {
    const day = date.toLocaleString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
    const hour = String(date.getUTCHours()).padStart(2, "0");
    return `${day} ${hour}:00`;
  }
  return formatGenreAxisDate(timestamp, range);
}
