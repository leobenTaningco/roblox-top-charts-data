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
  const [range, setRange] = useState<HistoryRangeKey>("3d");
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

  if (error) {
    return (
      <div className="min-h-64 p-8 text-red-500">
        <p>{error}</p>
      </div>
    );
  }

  const rangeLabel = rangeLabels[range];

  return (
    <div className="mx-auto max-w-[1400px] px-6 py-6">
      <div className="mb-6 flex items-baseline justify-between gap-2">
        <h1 className="text-base font-semibold uppercase tracking-wide text-ink">
          Growth — {rangeLabel}
        </h1>
      </div>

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

      {/* Range toggle */}
      <div className="mt-6 flex gap-1">
        {HISTORY_RANGES.map((r) => (
          <button
            key={r.key}
            role="radio"
            aria-checked={range === r.key}
            type="button"
            onClick={() => setRange(r.key)}
            className={`border-${range === r.key ? "rule-strong" : "transparent"} ${
              range === r.key ? "bg-paper-deep font-semibold text-ink" : "text-ink-faint hover:text-ink"
            } transition-colors`}
          >
            {r.label}
          </button>
        ))}
      </div>
    </div>
  );
}