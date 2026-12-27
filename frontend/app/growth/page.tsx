"use client";

import { useEffect, useState } from "react";
import { HISTORY_RANGES, type HistoryRangeKey } from "@/lib/types";
import { resolveHistoryRange } from "@/lib/queries";
import {
  getGameGrowth,
  type GameGrowth,
  type GenreMarketGrowth,
  type TrackedMarketGrowth,
} from "@/lib/queries";
import { GameGrowthChartContainer } from "@/components/GameGrowthChart";
import { GenreGrowthChartContainer } from "@/components/GenreGrowthChart";

export default function GrowthPage() {
  const [range, setRange] = useState<HistoryRangeKey>("1w");
  const [growers, setGrowers] = useState<GameGrowth[]>([]);
  const [losers, setLosers] = useState<GameGrowth[]>([]);
  const [byGenre, setByGenre] = useState<GenreMarketGrowth[]>([]);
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
        const { growers: g, losers: l, market, byGenre } = await getGameGrowth(fromUtc, toUtc, 15);
        if (!isCurrentRequest) return;
        setGrowers(g);
        setLosers(l);
        setMarketGrowth(market);
        setByGenre(byGenre);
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
      <div className="mb-6 flex items-baseline justify-between gap-2">
        <h1 className="text-base font-semibold uppercase tracking-wide text-ink">
          Growth — {rangeLabel}
        </h1>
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
      </div>

      {error && (
        <p role="alert" className="mb-4 border-hairline border-rule-strong bg-paper p-4 text-data text-loss">
          Couldn&apos;t load growth data: {error}
        </p>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Games growth chart */}
        <div>
          <GameGrowthChartContainer
            range={range}
            growers={growers}
            losers={losers}
            isLoading={isLoading}
          />
        </div>

        {/* Genres growth chart */}
        <div>
          <GenreGrowthChartContainer
            range={range}
            market={marketGrowth}
            byGenre={byGenre}
            isLoading={isLoading}
          />
        </div>
      </div>

    </div>
  );
}