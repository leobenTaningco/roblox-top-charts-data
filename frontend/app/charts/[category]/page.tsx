"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  CATEGORY_LABELS,
  HISTORY_RANGES,
  type CategorySnapshot,
  type ChartCategory,
  type HistoryRangeKey,
  type RankedGame,
} from "@/lib/types";
import { getCategorySnapshot } from "@/lib/queries";
import { formatCount, formatUtcTime, isStale } from "@/lib/format";
import { CATEGORY_HUES } from "@/lib/tokens";
import { DeltaBadge } from "@/components/DeltaBadge";
import { GameEnrichmentSummary } from "@/components/GameEnrichmentSummary";
import { GenreTrendChart } from "@/components/GenreTrendChart";

/**
 * One chart category's full page: a snapshot-to-snapshot entry/exit view
 * above the category's complete snapshot table. Serves /charts/top-trending,
 * /charts/up-and-coming,
 * /charts/top-playing-now, and /charts/top-earning; the SiteHeader Charts
 * menu and CategoryPanel "Full chart" links already target these routes.
 */
export default function ChartCategoryPage() {
  const params = useParams();
  const category = typeof params.category === "string" ? params.category : "";
  const cat = category as ChartCategory;
  return <ChartCategoryView key={cat} category={cat} />;
}

function ChartCategoryView({ category }: { category: ChartCategory }) {
  const [snap, setSnap] = useState<CategorySnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [historyRange, setHistoryRange] = useState<HistoryRangeKey>("1w");

  useEffect(() => {
    let cancelled = false;
    setSnap(null);
    setError(null);
    getCategorySnapshot(category)
      .then((s) => {
        if (!cancelled) setSnap(s);
      })
      .catch((err: Error) => {
        if (!cancelled) setError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, [category]);

  const hue = CATEGORY_HUES[category];

  return (
    <div className="mx-auto max-w-[1400px] px-6 py-6">
      <nav aria-label="Breadcrumb" className="mb-3 text-data text-ink-faint">
        <Link href="/" className="no-underline hover:text-accent hover:underline">
          Overview
        </Link>
        <span className="mx-1.5">/</span>
        <span style={{ color: hue }}>{CATEGORY_LABELS[category]}</span>
      </nav>

      <header className="mb-5 flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-base font-semibold uppercase tracking-wide text-ink">
          <span aria-hidden className="mr-2 inline-block h-2.5 w-2.5" style={{ backgroundColor: hue }} />
          {CATEGORY_LABELS[category]}
        </h1>
        {snap?.currentAt && (
          <span
            className={`font-mono text-data tabular-nums ${isStale(snap.currentAt) ? "font-semibold text-loss" : "text-ink-faint"}`}
          >
            Snapshot {formatUtcTime(snap.currentAt)} UTC
            {isStale(snap.currentAt) ? " · delayed" : ""}
          </span>
        )}
      </header>

      <SnapshotSummary snapshot={snap} error={error} />
      <ChartMovement snapshot={snap} error={error} />

      <section aria-labelledby="historical-context-heading" className="mb-6">
        <header className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 id="historical-context-heading" className="text-sm font-semibold uppercase tracking-wide text-ink">
              Historical player-count context
            </h2>
            <p className="mt-1 text-data text-ink-soft">
              Player counts for games in this category, grouped by genre at each scrape. This is not a
              category score or official rank.
            </p>
          </div>
          <HistoryRangeControl range={historyRange} onChange={setHistoryRange} />
        </header>
        <div className="bg-paper px-2 py-2">
          <GenreTrendChart range={historyRange} category={category} />
        </div>
      </section>

      {/* Full category table: every ranked game with movement and enrichment. */}
      <section aria-labelledby="games-heading">
        <div className="flex items-baseline justify-between border-b-hairline border-rule-strong bg-paper px-4 pb-2 pt-3">
          <h2 id="games-heading" className="text-sm font-semibold uppercase tracking-wide">
            Full chart
          </h2>
          {snap && (
            <span className="text-data text-ink-faint">
              {snap.games.length} games
              {snap.previousAt ? ` · player comparison vs ${formatUtcTime(snap.previousAt)} UTC` : ""}
            </span>
          )}
        </div>

        {error ? (
          <div className="bg-paper p-4">
            <p className="text-data-lg font-medium text-loss">
              Couldn&apos;t load {CATEGORY_LABELS[category]}.
            </p>
            <p className="mt-1 text-data text-ink-soft">{error}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-2 border-hairline border-rule-strong bg-ground px-3 py-1.5 text-data font-semibold hover:bg-paper-deep"
            >
              Retry
            </button>
          </div>
        ) : snap === null ? (
          <ChartTableSkeleton />
        ) : snap.games.length === 0 ? (
          <div className="bg-paper p-4">
            <p className="text-data-lg font-medium text-ink">
              No {CATEGORY_LABELS[category]} data yet.
            </p>
            <p className="mt-1 text-data text-ink-soft">
              This category has no snapshots in the archive.
            </p>
          </div>
        ) : (
          <ChartTable games={snap.games} />
        )}
      </section>
    </div>
  );
}

function SnapshotSummary({
  snapshot,
  error,
}: {
  snapshot: CategorySnapshot | null;
  error: string | null;
}) {
  const hasComparison = Boolean(snapshot?.previousAt);
  const entered = snapshot?.games.filter((game) => game.entered).length ?? 0;
  const exited = snapshot?.exited.length ?? 0;
  const continued = snapshot?.games.filter((game) => !game.entered && game.player_delta !== null) ?? [];
  const gainedPlayers = continued.filter((game) => (game.player_delta ?? 0) > 0).length;
  const lostPlayers = continued.filter((game) => (game.player_delta ?? 0) < 0).length;
  const unchanged = continued.filter((game) => game.player_delta === 0).length;

  return (
    <section aria-labelledby="snapshot-summary-heading" className="mb-5">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="snapshot-summary-heading" className="text-sm font-semibold uppercase tracking-wide text-ink">
          Snapshot summary
        </h2>
        <p className="text-data text-ink-faint">
          {snapshot?.previousAt
            ? `Compared with ${formatUtcTime(snapshot.previousAt)} UTC`
            : snapshot?.currentAt
            ? "No previous snapshot available"
            : error
            ? "Snapshot comparison unavailable"
            : "Loading snapshot comparison"}
        </p>
      </div>
      <div className="grid grid-cols-2 gap-px bg-rule-strong md:grid-cols-4">
        <SummaryMetric label="Games in latest snapshot" value={snapshot ? String(snapshot.games.length) : "—"} />
        <SummaryMetric label="Entered since previous" value={hasComparison ? String(entered) : "—"} />
        <SummaryMetric label="Absent since previous" value={hasComparison ? String(exited) : "—"} />
        <SummaryMetric
          label="Continuing games by player-count change"
          value={hasComparison ? `↑ ${gainedPlayers} · ↓ ${lostPlayers}` : "—"}
          detail={hasComparison ? `games · ${unchanged} unchanged` : undefined}
        />
      </div>
      <p className="mt-2 text-data text-ink-faint">
        Category membership comes from the source chart. Positions below are sorted by player count, not
        Roblox&apos;s official category rank; player changes compare these two snapshots only.
      </p>
    </section>
  );
}

function SummaryMetric({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return (
    <div className="min-w-0 bg-paper px-4 py-3">
      <p className="text-data text-ink-faint">{label}</p>
      <p className="mt-1 font-mono text-data-lg font-semibold tabular-nums text-ink">{value}</p>
      {detail && <p className="mt-0.5 text-data text-ink-faint">{detail}</p>}
    </div>
  );
}

function HistoryRangeControl({
  range,
  onChange,
}: {
  range: HistoryRangeKey;
  onChange: (range: HistoryRangeKey) => void;
}) {
  const labels: Record<HistoryRangeKey, string> = {
    "3h": "3 hours",
    "1d": "Daily",
    "3d": "3 days",
    "1w": "Weekly",
    "1mo": "Monthly",
  };
  return (
    <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="Historical chart time range">
      {HISTORY_RANGES.map((option) => (
        <button
          key={option.key}
          type="button"
          role="radio"
          aria-checked={range === option.key}
          onClick={() => onChange(option.key)}
          className={`border-hairline px-2 py-1 text-data ${
            range === option.key
              ? "border-rule-strong bg-paper-deep font-semibold text-ink"
              : "border-transparent text-ink-faint hover:text-ink"
          }`}
        >
          {labels[option.key]}
        </button>
      ))}
    </div>
  );
}

interface MovementGame {
  universe_id: number;
  game_name: string;
  genre_l1: string | null;
  genre_l2?: string | null;
  player_count: number;
}

function ChartMovement({
  snapshot,
  error,
}: {
  snapshot: CategorySnapshot | null;
  error: string | null;
}) {
  const entered: MovementGame[] = snapshot
    ? snapshot.games
        .filter((game) => game.entered)
        .map((game) => ({
          universe_id: game.universe_id,
          game_name: game.game_name,
          genre_l1: game.enrichment?.genre_l1 ?? game.genre_l1,
          genre_l2: game.enrichment?.genre_l2,
          player_count: game.current_player_count,
        }))
    : [];
  const exited: MovementGame[] = snapshot
    ? snapshot.exited.map((game) => ({
        universe_id: game.universe_id,
        game_name: game.game_name,
        genre_l1: game.genre_l1,
        player_count: game.last_player_count,
      }))
    : [];

  return (
    <section aria-labelledby="chart-movement-heading" className="mb-6">
      <header className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="chart-movement-heading" className="text-sm font-semibold uppercase tracking-wide text-ink">
          Snapshot-to-snapshot movement
        </h2>
        <span className="font-mono text-data text-ink-faint">
          {snapshot?.previousAt
            ? `Previous snapshot: ${formatUtcTime(snapshot.previousAt)} UTC`
            : "No earlier snapshot available"}
        </span>
      </header>

      {error ? (
        <p className="bg-paper p-4 text-data text-loss">Couldn&apos;t load chart movement: {error}</p>
      ) : snapshot === null ? (
        <p className="bg-paper p-4 text-data text-ink-faint">Loading chart movement…</p>
      ) : !snapshot.previousAt ? (
        <p className="bg-paper p-4 text-data text-ink-soft">
          A second snapshot is needed to show games entering or leaving this chart.
        </p>
      ) : (
        <>
          <p className="mb-2 text-data text-ink-faint">
            These lists show category entries and exits since the previous snapshot, not longer-term history.
          </p>
          <div className="grid gap-px bg-rule-strong md:grid-cols-2">
            <MovementColumn title="Entered this snapshot" games={entered} direction="gain" />
            <MovementColumn title="Absent from this snapshot" games={exited} direction="loss" />
          </div>
        </>
      )}
    </section>
  );
}

function MovementColumn({
  title,
  games,
  direction,
}: {
  title: string;
  games: MovementGame[];
  direction: "gain" | "loss";
}) {
  const colorClass = direction === "gain" ? "text-gain" : "text-loss";
  return (
    <div className="min-w-0 bg-paper">
      <h3 className="flex items-center justify-between border-b-hairline border-rule px-4 py-2 text-data font-semibold uppercase tracking-wide">
        <span className={colorClass}>{title}</span>
        <span className={`font-mono tabular-nums ${colorClass}`}>{games.length}</span>
      </h3>
      {games.length === 0 ? (
        <p className="px-4 py-3 text-data text-ink-faint">No games {direction === "gain" ? "entered" : "left"} this snapshot.</p>
      ) : (
        <ul className="divide-y divide-rule">
          {games.map((game) => (
            <li
              key={game.universe_id}
              className="flex items-baseline justify-between gap-3 px-4 py-2 hover:bg-paper-deep"
            >
              <div className="min-w-0">
                <Link
                  href={`/games/${game.universe_id}`}
                  className="block truncate text-data-lg text-ink no-underline hover:text-accent hover:underline"
                  title={game.game_name}
                >
                  {game.game_name}
                </Link>
                <p
                  title={`${game.genre_l1 ?? "Genre unavailable"}${game.genre_l2 ? ` / ${game.genre_l2}` : ""}`}
                  className="truncate text-data text-ink-faint"
                >
                  {game.genre_l1 ?? "Genre unavailable"}
                  {game.genre_l2 ? ` / ${game.genre_l2}` : ""}
                </p>
              </div>
              <span className="shrink-0 font-mono text-data tabular-nums text-ink-soft">
                {formatCount(game.player_count)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Full snapshot table: position, game, players, movement, genre enrichment. */
function ChartTable({ games }: { games: RankedGame[] }) {
  type SortKey = "position" | "game" | "players" | "change" | "genre";
  const [sortKey, setSortKey] = useState<SortKey>("position");
  const [sortAsc, setSortAsc] = useState(true);
  const sortedGames = useMemo(() => {
    const copy = [...games];
    copy.sort((a, b) => {
      let result = 0;
      if (sortKey === "position") result = a.position - b.position;
      if (sortKey === "game") result = a.game_name.localeCompare(b.game_name);
      if (sortKey === "players") result = a.current_player_count - b.current_player_count;
      if (sortKey === "change") {
        result = (a.player_delta ?? -Infinity) - (b.player_delta ?? -Infinity);
        if (a.entered) result = -1;
        if (b.entered) result = 1;
      }
      if (sortKey === "genre") result = (a.genre_l1 ?? "").localeCompare(b.genre_l1 ?? "");
      return sortAsc ? result : -result;
    });
    return copy;
  }, [games, sortKey, sortAsc]);

  function sortBy(key: SortKey) {
    if (sortKey === key) setSortAsc((value) => !value);
    else {
      setSortKey(key);
      setSortAsc(key === "position" || key === "game" || key === "genre");
    }
  }

  function SortHeader({ label, column }: { label: string; column: SortKey }) {
    const active = sortKey === column;
    return (
      <button
        type="button"
        onClick={() => sortBy(column)}
        className={`w-full font-semibold uppercase tracking-wide hover:text-accent ${sortKey === column ? "text-ink" : ""}`}
        aria-label={`Sort by ${label}${active ? `, currently ${sortAsc ? "ascending" : "descending"}` : ""}`}
      >
        {label}
        {active && <span className="ml-1" aria-hidden>{sortAsc ? "▲" : "▼"}</span>}
      </button>
    );
  }

  return (
    <div className="overflow-x-auto bg-paper">
      <table className="w-full border-collapse text-data-lg">
        <thead>
          <tr className="border-b-hairline border-rule-strong text-left text-data uppercase tracking-wide text-ink-faint">
            <th scope="col" className="px-4 py-2 font-semibold">
              <SortHeader label="Players rank" column="position" />
            </th>
            <th scope="col" className="px-4 py-2 font-semibold">
              <SortHeader label="Game" column="game" />
            </th>
            <th scope="col" className="px-4 py-2 text-right font-semibold">
              <SortHeader label="Players" column="players" />
            </th>
            <th scope="col" className="px-4 py-2 text-right font-semibold">
              <SortHeader label="Player Δ" column="change" />
            </th>
            <th scope="col" className="hidden px-4 py-2 font-semibold md:table-cell">
              <SortHeader label="Genre" column="genre" />
            </th>
          </tr>
        </thead>
        <tbody>
          {sortedGames.map((game) => (
            <tr
              key={game.universe_id}
              className="border-b-hairline border-rule last:border-b-0 hover:bg-paper-deep"
            >
              <td className="px-4 py-1.5 text-right font-mono tabular-nums text-ink-faint">
                {game.position}
              </td>
              <td className="px-4 py-1.5">
                {game.entered && (
                  <span className="mr-1.5 inline-block border-hairline border-gain px-1 py-0.5 font-mono text-data font-semibold uppercase tracking-wide text-gain">
                    New
                  </span>
                )}
                <div className="min-w-0">
                  <Link
                    href={`/games/${game.universe_id}`}
                    className="block max-w-[32rem] truncate text-ink no-underline hover:text-accent hover:underline"
                    title={game.game_name}
                  >
                    {game.game_name}
                  </Link>
                  <GameEnrichmentSummary
                    enrichment={game.enrichment}
                    status={game.enrichment_status}
                  />
                </div>
              </td>
              <td className="px-4 py-1.5 text-right font-mono font-semibold tabular-nums text-ink">
                {formatCount(game.current_player_count)}
              </td>
              <td className="px-4 py-1.5 text-right">
                <DeltaBadge delta={game.player_delta} />
              </td>
              {/* genre_l1 from the snapshot row when present; enrichment adds genre_l2 color-coded by genre identity. */}
              <td className="hidden px-4 py-1.5 md:table-cell">
                <GenreCell
                  snapshotGenre={game.genre_l1}
                  enrichment={game.enrichment}
                  status={game.enrichment_status}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Genre L1/L2 pair for one row; L1 tinted by the same genre palette as the trend chart. */
function GenreCell({
  snapshotGenre,
  enrichment,
  status,
}: {
  snapshotGenre: string | null;
  enrichment: RankedGame["enrichment"];
  status: RankedGame["enrichment_status"];
}) {
  const l1 = enrichment?.genre_l1 ?? snapshotGenre;
  const l2 = enrichment?.genre_l2 ?? null;
  const label = [l1, l2].filter(Boolean).join(" / ");
  if (status === "pending") {
    return <span title={label || undefined} className="text-data text-ink-faint">{l1 ?? "—"}</span>;
  }
  if (!l1 && !l2) {
    return <span className="text-data text-ink-faint">—</span>;
  }
  return (
    <span title={label} className="text-data text-ink-soft">
      {l1 ?? "—"}
      {l2 ? <span className="text-ink-faint"> / {l2}</span> : null}
    </span>
  );
}

function ChartTableSkeleton() {
  return (
    <div className="bg-paper p-4" aria-hidden>
      {Array.from({ length: 10 }).map((_, i) => (
        <div key={i} className="mb-2 flex items-center gap-3">
          <div className="h-4 w-8 animate-pulse bg-rule" />
          <div className="h-4 flex-1 animate-pulse bg-rule" style={{ maxWidth: `${90 - i * 4}%` }} />
          <div className="h-4 w-16 animate-pulse bg-rule" />
          <div className="h-4 w-14 animate-pulse bg-rule" />
        </div>
      ))}
    </div>
  );
}
