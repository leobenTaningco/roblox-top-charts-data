"use client";

import { useEffect, useState } from "react";
import { HISTORY_RANGES, type HistoryRangeKey } from "@/lib/types";
import {
  resolveHistoryRange,
  getGenreStats,
  getHistoryRanges,
  formatRangeLabel,
} from "@/lib/queries";
import { GenreEndpointCharts } from "@/components/GenreEndpointCharts";
import { formatCompact } from "@/lib/format";

export default function GenresPage() {
  const [range, setRange] = useState<HistoryRangeKey>("3d");
  const [genreStats, setGenreStats] = useState<
    Array<{ genre: string; totalPlayers: number; gameCount: number } | null> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchGenreStats = async () => {
      try {
        setLoading(true);
        setError(null);
        const { fromUtc, toUtc } = resolveHistoryRange(range);
        const stats = await getGenreStats(fromUtc, toUtc, 10);
        setGenreStats(stats);
      } catch (e: any) {
        setError(e.message ?? "Unknown error");
      } finally {
        setLoading(false);
      }
    };

    fetchGenreStats();
  }, [range]);

  const ranges = useHistoryRanges();

  if (loading) {
    return (
      <div className="min-h-64 p-8 text-ink-faint">
        <p>Loading genre data…</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-64 p-8 text-red-500">
        <p>{error}</p>
      </div>
    );
  }

  if (!genreStats) {
    return (
      <div className="min-h-64 p-8 text-ink-faint">
        <p>No genre data available.</p>
      </div>
    );
  }

  const rangeLabel = formatRangeLabel(range);

  return (
    <div className="mx-auto max-w-[1400px] px-6 py-8">
      <header className="mb-6">
        <h1 className="text-2xl font-semibold uppercase tracking-wide text-ink">
          Genre Popularity — {rangeLabel}
        </h1>
        <p className="mt-2 text-data text-ink-faint small">
          Top genres by total concurrent players over the past {rangeLabel}.
          Data is refreshed per scrape pass; games appearing in multiple chart
          categories are deduplicated per pass.
        </p>
      </header>

      <GenreEndpointCharts range={range} />

      {/* Range toggle */}
      <div className="mt-6 flex gap-1">
        {ranges.map((r) => (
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

/* Backward-compatible hook for range options. */
function useHistoryRanges() {
  return HISTORY_RANGES;
}