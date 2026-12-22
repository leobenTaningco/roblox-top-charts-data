"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  CHART_CATEGORIES,
  CATEGORY_LABELS,
  type CategorySnapshot,
  type ChartCategory,
  type ExitedGame,
} from "@/lib/types";
import { CATEGORY_HUES } from "@/lib/tokens";
import { getCategorySnapshot } from "@/lib/queries";
import { CategoryPanel } from "@/components/CategoryPanel";
import { MoversTable, type MoverRow } from "@/components/MoversTable";

/**
 * Overview — the four chart categories side by side, plus what changed since
 * each category's previous snapshot. Rows are ordered by current player count
 * (derived; Roblox's official rank is not stored — see the /data note).
 */
export default function OverviewPage() {
  const [snaps, setSnaps] = useState<Partial<Record<ChartCategory, CategorySnapshot>>>({});
  const [errors, setErrors] = useState<Partial<Record<ChartCategory, string>>>({});
  const [loading, setLoading] = useState(true);
  const settledRef = useRef(new Set<ChartCategory>());

  useEffect(() => {
    let cancelled = false;

    // Each category loads and fails independently.
    for (const category of CHART_CATEGORIES) {
      getCategorySnapshot(category)
        .then((snap) => {
          if (cancelled) return;
          setSnaps((s) => ({ ...s, [category]: snap }));
          setErrors((e) => {
            if (!(category in e)) return e;
            const next = { ...e };
            delete next[category];
            return next;
          });
        })
        .catch((err: Error) => {
          if (cancelled) return;
          setSnaps((s) => ({
            ...s,
            [category]: { category, games: [], currentAt: "", previousAt: null, exited: [] },
          }));
          setErrors((e) => ({ ...e, [category]: err.message }));
        })
        .finally(() => {
          if (!cancelled) {
            settledRef.current.add(category);
            if (settledRef.current.size === CHART_CATEGORIES.length) setLoading(false);
          }
        });
    }

    return () => {
      cancelled = true;
    };
  }, []);

  // Movers: every ranked game with movement, scoped to its category's own
  // comparison basis. Entered games move by their full count (they were at 0
  // for this chart); all rows carry the previous-snapshot stamp per category.
  const moverRows: MoverRow[] = useMemo(() => {
    const rows: MoverRow[] = [];
    for (const category of CHART_CATEGORIES) {
      const snap = snaps[category];
      if (!snap || errors[category]) continue;
      for (const g of snap.games) {
        if (g.entered) {
          rows.push({
            universe_id: g.universe_id,
            game_name: g.game_name,
            category,
            current_player_count: g.current_player_count,
            player_delta: g.current_player_count,
            compared_at: snap.previousAt ?? snap.currentAt,
            entered: true,
            enrichment: g.enrichment,
            enrichment_status: g.enrichment_status,
          });
        } else if (g.player_delta !== null) {
          rows.push({
            universe_id: g.universe_id,
            game_name: g.game_name,
            category,
            current_player_count: g.current_player_count,
            player_delta: g.player_delta,
            compared_at: snap.previousAt ?? snap.currentAt,
            entered: false,
            enrichment: g.enrichment,
            enrichment_status: g.enrichment_status,
          });
        }
      }
    }
    return rows.sort((a, b) => Math.abs(b.player_delta) - Math.abs(a.player_delta)).slice(0, 12);
  }, [snaps, errors]);

  // Cross-category overlap: distinct games on 2+ charts right now.
  const overlap = useMemo(() => {
    const counts = new Map<number, number>();
    for (const category of CHART_CATEGORIES) {
      for (const g of snaps[category]?.games ?? []) {
        counts.set(g.universe_id, (counts.get(g.universe_id) ?? 0) + 1);
      }
    }
    let multi = 0;
    for (const c of counts.values()) if (c > 1) multi += 1;
    return { multi, total: counts.size };
  }, [snaps]);

  // Exited chips are derived here so CategoryPanel stays presentational.
  const exitedByCategory = useMemo(() => {
    const map: Partial<Record<ChartCategory, ExitedGame[]>> = {};
    for (const category of CHART_CATEGORIES) {
      const snap = snaps[category];
      if (snap && !errors[category]) map[category] = snap.exited;
    }
    return map;
  }, [snaps, errors]);

  return (
    <div className="mx-auto max-w-[1400px] px-6 py-6">
      <div className="mb-5 flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-base font-semibold uppercase tracking-wide text-ink">The charts, right now</h1>
        {overlap.total > 0 && (
          <p className="text-data text-ink-soft">
            {overlap.multi} of {overlap.total} charted games appear on more than one chart.
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {CHART_CATEGORIES.map((category) => (
          <CategoryPanel
            key={category}
            category={category}
            games={snaps[category]?.games ?? null}
            snapshotTime={snaps[category]?.currentAt ?? null}
            exited={exitedByCategory[category]}
            error={errors[category] ?? null}
          />
        ))}
      </div>

      <div className="mt-6">
        <MoversTable rows={moverRows} loading={loading} />
      </div>
    </div>
  );
}
