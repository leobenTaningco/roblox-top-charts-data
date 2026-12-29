"use client";

import { useEffect, useState } from "react";
import { HISTORY_RANGES, type HistoryRangeKey } from "@/lib/types";
import { resolveHistoryRange } from "@/lib/queries";
import {
  getGameGrowth,
  type GameGrowth,
  type GenreGameGrowth,
  type GenreMarketGrowth,
  type TrackedMarketGrowth,
} from "@/lib/queries";
import { GameGrowthChartContainer } from "@/components/GameGrowthChart";
import { GenreGrowthChartContainer } from "@/components/GenreGrowthChart";
import { GameGrowthByGenreTable, GenreGrowthTable } from "@/components/GrowthTables";

export default function GrowthPage() {
  const [range, setRange] = useState<HistoryRangeKey>("1w");
  const [layout, setLayout] = useState<"genre-first" | "game-first">("genre-first");
  const [growers, setGrowers] = useState<GameGrowth[]>([]);
  const [losers, setLosers] = useState<GameGrowth[]>([]);
  const [byGenre, setByGenre] = useState<GenreMarketGrowth[]>([]);
  const [gamesByGenre, setGamesByGenre] = useState<GenreGameGrowth[]>([]);
  const [marketGrowth, setMarketGrowth] = useState<TrackedMarketGrowth>({
    baseline_players: 0,
    current_players: 0,
    player_delta: 0,
    growth_rate: null,
    game_count: 0,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const rangeLabels: Record<HistoryRangeKey, string> = {
    "3h": "3 hours",
    "1d": "Daily",
    "3d": "3 days",
    "1w": "Weekly",
    "1mo": "Monthly",
  };

  useEffect(() => {
    let isCurrentRequest = true;

    const fetchGrowth = async () => {
      try {
        setIsLoading(true);
        setError(null);
        const { fromUtc, toUtc } = resolveHistoryRange(range);
        const { growers: g, losers: l, market, byGenre, gamesByGenre } =
          await getGameGrowth(fromUtc, toUtc, 15);
        if (!isCurrentRequest) return;
        setGrowers(g);
        setLosers(l);
        setMarketGrowth(market);
        setByGenre(byGenre);
        setGamesByGenre(gamesByGenre);
      } catch (e) {
        if (isCurrentRequest) {
          setError((e as Error).message ?? "Unknown error");
        }
      } finally {
        if (isCurrentRequest) {
          setIsLoading(false);
        }
      }
    };

    fetchGrowth();
    return () => {
      isCurrentRequest = false;
    };
  }, [range]);

  const rangeLabel = rangeLabels[range];

  return (
    <div className="mx-auto max-w-[1400px] px-6 py-6">
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-baseline sm:justify-between">
        <h1 className="text-base font-semibold uppercase tracking-wide text-ink">
          Growth — {rangeLabel}
        </h1>
        <div className="flex flex-col gap-3 sm:items-end">
          <div
            role="radiogroup"
            aria-label="Growth comparison range"
            className="flex flex-wrap gap-1"
          >
            {HISTORY_RANGES.map((r) => (
              <button
                key={r.key}
                role="radio"
                aria-checked={range === r.key}
                tabIndex={range === r.key ? 0 : -1}
                type="button"
                onClick={() => setRange(r.key)}
                onKeyDown={(event) => {
                  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
                  event.preventDefault();
                  const index = HISTORY_RANGES.findIndex((item) => item.key === range);
                  const step = event.key === "ArrowRight" ? 1 : -1;
                  const next = HISTORY_RANGES[(index + step + HISTORY_RANGES.length) % HISTORY_RANGES.length];
                  setRange(next.key);
                }}
                className={`border-hairline px-2.5 py-1 text-data ${
                  range === r.key
                    ? "border-rule-strong bg-paper-deep font-semibold text-ink"
                    : "border-transparent text-ink-faint hover:text-ink"
                }`}
              >
                {rangeLabels[r.key]}
              </button>
            ))}
          </div>
          <div role="radiogroup" aria-label="Growth layout" className="flex flex-wrap gap-1">
            {([
              ["genre-first", "Genre chart + game table"],
              ["game-first", "Game chart + genre table"],
            ] as const).map(([value, label]) => (
              <button
                key={value}
                role="radio"
                aria-checked={layout === value}
                tabIndex={layout === value ? 0 : -1}
                type="button"
                onClick={() => setLayout(value)}
                onKeyDown={(event) => {
                  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
                  event.preventDefault();
                  setLayout(layout === "genre-first" ? "game-first" : "genre-first");
                }}
                className={`border-hairline px-2.5 py-1 text-data ${
                  layout === value
                    ? "border-rule-strong bg-paper-deep font-semibold text-ink"
                    : "border-transparent text-ink-faint hover:text-ink"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {error && (
        <p role="alert" className="mb-4 border-hairline border-rule-strong bg-paper p-4 text-data text-loss">
          Couldn&apos;t load growth data: {error}
        </p>
      )}

      {layout === "genre-first" ? (
        <div className="space-y-8">
          <GenreGrowthChartContainer
            range={range}
            market={marketGrowth}
            byGenre={byGenre}
            isLoading={isLoading}
          />
          <GameGrowthByGenreTable
            range={range}
            groups={gamesByGenre.filter((group) =>
              byGenre.some(
                (genre) =>
                  genre.genre_l1 === group.genre_l1 &&
                  genre.percentage_point_difference !== null,
              ),
            )}
            isLoading={isLoading}
          />
        </div>
      ) : (
        <div className="space-y-8">
          <GameGrowthChartContainer
            range={range}
            growers={growers}
            losers={losers}
            isLoading={isLoading}
          />
          <GenreGrowthTable
            range={range}
            genres={byGenre}
            isLoading={isLoading}
          />
        </div>
      )}
    </div>
  );
}
