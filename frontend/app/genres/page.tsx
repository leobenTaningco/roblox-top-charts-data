"use client";

import { useState } from "react";
import {
  GenreEndpointCharts,
  GENRE_RANGES,
  type GenreRangeKey,
} from "@/components/GenreEndpointCharts";
import { GenreInsights } from "@/components/GenreInsights";
import { formatRangeLabel } from "@/lib/queries";

export default function GenresPage() {
  const [range, setRange] = useState<GenreRangeKey>("1w");

  const RANGE_LABELS: Record<GenreRangeKey, string> = {
    "3h": "3 hours",
    "1d": "Daily",
    "3d": "3 days",
    "1w": "Weekly",
    "1mo": "Monthly",
  };

  const rangeLabel = formatRangeLabel(range);

  return (
    <div className="mx-auto max-w-[1400px] px-6 py-8">
      <header className="mb-6">
        <h1 className="text-2xl font-semibold uppercase tracking-wide text-ink">
          Genre Popularity — {rangeLabel}
        </h1>
        <p className="mt-2 text-data text-ink-faint">
          Top genres by total concurrent players over the past {rangeLabel}.
          Data is refreshed per scrape pass; games appearing in multiple chart
          categories are deduplicated per pass.
        </p>
      </header>

      {/* Range toggle */}
      <div
        role="radiogroup"
        aria-label="History range"
        className="mb-6 inline-flex gap-1 border border-rule bg-paper p-1"
      >
        {GENRE_RANGES.map((r) => {
          const active = range === r.key;
          return (
            <button
              key={r.key}
              role="radio"
              aria-checked={active}
              type="button"
              onClick={() => setRange(r.key)}
              className={`border px-3 py-1.5 text-data transition-colors ${
                active
                  ? "border-rule-strong bg-paper-deep font-semibold text-ink"
                  : "border-transparent text-ink-faint hover:text-ink"
              }`}
            >
              {RANGE_LABELS[r.key]}
            </button>
          );
        })}
      </div>

      <GenreEndpointCharts range={range} />
      <GenreInsights range={range} />
    </div>
  );
}
