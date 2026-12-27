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
 * (derived; Roblox's official rank is not stored).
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

  // Continuing games only are player-movement observations. Entrants and exits
  // are separate category-presence events and must not use an invented baseline.
  const moverRows: MoverRow[] = useMemo(() => {
    const rows: MoverRow[] = [];
    for (const category of CHART_CATEGORIES) {
      const snap = snaps[category];
      if (!snap || errors[category]) continue;
      for (const g of snap.games) {
        if (!g.entered && g.player_delta !== null) {
          rows.push({
            universe_id: g.universe_id,
            game_name: g.game_name,
            category,
            current_player_count: g.current_player_count,
            player_delta: g.player_delta,
            compared_at: snap.previousAt ?? snap.currentAt,
            current_at: snap.currentAt,
            entered: false,
            enrichment: g.enrichment,
            enrichment_status: g.enrichment_status,
          });
        }
      }
    }
    return rows.sort((a, b) => Math.abs(b.player_delta) - Math.abs(a.player_delta)).slice(0, 12);
  }, [snaps, errors]);

  const entrants = useMemo(
    () =>
      CHART_CATEGORIES.flatMap((category) =>
        (snaps[category]?.games ?? [])
          .filter((game) => game.entered)
          .map((game) => ({
            universe_id: game.universe_id,
            game_name: game.game_name,
            category,
            current_player_count: game.current_player_count,
            observed_at: snaps[category]?.currentAt ?? "",
            enrichment: game.enrichment,
            enrichment_status: game.enrichment_status,
          })),
      ),
    [snaps],
  );

  const exits = useMemo(
    () =>
      CHART_CATEGORIES.flatMap((category) =>
        (snaps[category]?.exited ?? []).map((game) => ({
          ...game,
          category,
          absent_at: snaps[category]?.currentAt ?? "",
          previous_at: snaps[category]?.previousAt ?? null,
        })),
      ),
    [snaps],
  );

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
        <h1 className="text-base font-semibold uppercase tracking-wide text-ink">Tracked charts, latest observations</h1>
        {overlap.total > 0 && (
          <p className="text-data text-ink-soft">
            <span className="font-mono tabular-nums">{overlap.multi}</span> of{" "}
            <span className="font-mono tabular-nums">{overlap.total}</span> games in the latest category
            cohorts appear on more than one chart.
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
            previousTime={snaps[category]?.previousAt ?? null}
            exited={exitedByCategory[category]}
            error={errors[category] ?? null}
          />
        ))}
      </div>

      <div className="mt-6">
        <MoversTable
          rows={moverRows}
          entrants={entrants}
          exits={exits}
          loading={loading}
        />
      </div>
    </div>
  );
}
