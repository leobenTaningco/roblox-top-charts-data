"use client";

import { useEffect, useState } from "react";
import { getLatestSnapshots } from "@/lib/queries";
import { ageOf, formatUtcTime, isStale } from "@/lib/format";
import { CATEGORY_LABELS, type ChartCategory } from "@/lib/types";

/**
 * Global freshness indicator.
 *
 * Shows the overall latest snapshot when every category is fresh; escalates
 * to name specific lagging categories — a globally fresh dataset must never
 * conceal a stale one.
 */
export function FreshnessIndicator() {
  const [state, setState] = useState<{
    latest: Record<string, { scraped_at: string; row_count: number }>;
    loaded: boolean;
    failed: boolean;
  }>({ latest: {}, loaded: false, failed: false });

  // Refresh on mount/navigation; no polling (per IA).
  useEffect(() => {
    let cancelled = false;
    getLatestSnapshots()
      .then((latest) => !cancelled && setState({ latest, loaded: true, failed: false }))
      .catch(() => !cancelled && setState({ latest: {}, loaded: true, failed: true }));
    return () => {
      cancelled = true;
    };
  }, []);

  if (state.failed) {
    return (
      <span className="inline-flex items-center gap-1.5 font-mono text-data text-loss" title="Could not load snapshot times">
        <span aria-hidden>●</span> freshness unavailable
      </span>
    );
  }

  if (!state.loaded) {
    return <span className="inline-block h-4 w-28 animate-pulse bg-rule" aria-hidden />;
  }

  const categories = Object.keys(state.latest) as ChartCategory[];
  if (categories.length === 0) {
    return (
      <span className="font-mono text-data text-ink-faint" title="No snapshots recorded yet">
        no data yet
      </span>
    );
  }

  const now = new Date();
  const staleCats = categories.filter((c) => isStale(state.latest[c].scraped_at, now));
  const newest = categories
    .map((c) => state.latest[c].scraped_at)
    .sort()
    .at(-1)!;

  if (staleCats.length === 0) {
    return (
      <span
        className="inline-flex items-center gap-1.5 font-mono text-data text-gain"
        title={`Latest snapshot ${formatUtcTime(newest)} UTC`}
      >
        <span aria-hidden>●</span> updated {ageOf(newest, now)}
      </span>
    );
  }

  // Escalate: name the lagging categories.
  const names = staleCats.map((c) => CATEGORY_LABELS[c]).join(", ");
  const detail = staleCats
    .map((c) => `${CATEGORY_LABELS[c]}: ${ageOf(state.latest[c].scraped_at, now)}`)
    .join(" · ");
  return (
    <span
      className="inline-flex items-center gap-1.5 font-mono text-data font-medium text-loss"
      title={`${staleCats.length} of ${categories.length} categories delayed — ${detail}`}
    >
      <span aria-hidden>●</span>
      {staleCats.length} of {categories.length} delayed — {names}
    </span>
  );
}
