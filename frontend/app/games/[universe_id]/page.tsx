"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  HISTORY_RANGES,
  CATEGORY_LABELS,
  type ChartCategory,
  type GameEnrichment,
  type GameStatRow,
  type HistoryRangeKey,
} from "@/lib/types";
import {
  getGameHistory,
  getGenreAggregations,
  fetchGameEnrichmentById,
  type GenreStat,
} from "@/lib/queries";
import { formatCount, formatUtc, formatUtcTime, likeRatio } from "@/lib/format";
import { GameHistoryChart } from "@/components/GameHistoryChart";
import { GenreChart } from "@/components/GenreChart";
import { GenreTrendChart } from "@/components/GenreTrendChart";

interface GameSummary {
  latest: GameStatRow;
  peak: number;
  up: number;
  down: number;
  firstSeen: string;
  categories: string[];
}

/**
 * Game detail — one game's player-count history, its enrichment summary, and
 * the genre landscape it sits in. The range toggle scopes the timeline;
 * summary stats come from the full archive.
 */
export default function GameDetailPage() {
  const params = useParams();
  const [rows, setRows] = useState<GameStatRow[] | null>(null);
  const [genres, setGenres] = useState<GenreStat[] | null>(null);
  const [enrichment, setEnrichment] = useState<GameEnrichment | null>(null);
  const [genreError, setGenreError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [range, setRange] = useState<HistoryRangeKey>("1w");
  const [genreTrendRange, setGenreTrendRange] = useState<HistoryRangeKey>("1w");

  const universeId = Number(params.universe_id);

  useEffect(() => {
    if (!Number.isFinite(universeId)) {
      setError("Invalid game id.");
      return;
    }
    let cancelled = false;
    getGameHistory(universeId)
      .then(({ rows }) => {
        if (!cancelled) setRows(rows);
      })
      .catch((err: Error) => {
        if (!cancelled) setError(err.message);
      });
    getGenreAggregations()
      .then((g) => {
        if (!cancelled) {
          setGenres(g);
          setGenreError(null);
        }
      })
      .catch((err: Error) => {
        if (!cancelled) {
          setGenres(null);
          setGenreError(err.message ?? "Couldn’t load genre data.");
        }
      });
    fetchGameEnrichmentById(universeId)
      .then((e) => {
        if (!cancelled) setEnrichment(e);
      })
      .catch(() => {
        if (!cancelled) setEnrichment(null);
      });
    return () => {
      cancelled = true;
    };
  }, [universeId]);

  const summary: GameSummary | null = useMemo(() => {
    if (!rows || rows.length === 0) return null;
    const latest = rows[rows.length - 1];
    const peak = rows.reduce((m, r) => Math.max(m, r.current_player_count), 0);
    const firstSeen = rows[0].scraped_at;
    const categories = [...new Set(rows.map((r) => r.chart_category))];
    return {
      latest,
      peak,
      up: latest.total_upvotes,
      down: latest.total_downvotes,
      firstSeen,
      categories,
    };
  }, [rows]);

  if (error) {
    return (
      <div className="p-4">
        <p className="text-data-lg font-medium text-loss">Couldn’t load this game.</p>
        <p className="mt-1 text-data text-ink-soft">{error}</p>
        <Link href="/" className="mt-2 inline-block text-data text-accent underline">
          ← Back to overview
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-6">
      <nav aria-label="Breadcrumb" className="mb-3 text-data text-ink-faint">
        <Link href="/" className="no-underline hover:text-accent hover:underline">
          Overview
        </Link>
        <span className="mx-1.5">/</span>
        <span className="text-ink-soft">Game</span>
      </nav>

      {!rows ? (
        <GamePageSkeleton />
      ) : rows.length === 0 ? (
        <div className="border-hairline border-rule-strong bg-paper p-6">
          <p className="text-data-lg font-medium text-ink">No data for this game.</p>
          <p className="mt-1 text-data text-ink-soft">
            It has no snapshots in the archive yet.
          </p>
        </div>
      ) : (
        <>
          <GameHeader summary={summary!} enrichment={enrichment} universeId={universeId} />

          {/* Timeline: the range toggle scopes this chart. */}
          <section aria-labelledby="history-heading" className="mt-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="history-heading" className="text-sm font-semibold uppercase tracking-wide text-ink">
                Player history
                <span className="ml-2 font-mono text-data font-normal normal-case text-ink-faint">
                  {rangeLabel(range)}
                </span>
              </h2>
              <div role="group" aria-label="History range" className="flex gap-1">
                {HISTORY_RANGES.map((r) => (
                  <button
                    key={r.key}
                    type="button"
                    onClick={() => setRange(r.key)}
                    aria-pressed={range === r.key}
                    className={`border-hairline px-2.5 py-1 font-mono text-data tabular-nums ${
                      range === r.key
                        ? "border-rule-strong bg-paper-deep font-semibold text-ink"
                        : "border-transparent text-ink-faint hover:text-ink"
                    }`}
                  >
                    {rangeLabel(r.key)}
                  </button>
                ))}
              </div>
            </div>
            <GameHistoryChart rows={rows} range={range} />
          </section>

          <GamePresence rows={rows} />

          {/* Genre landscape: total players + like ratio per genre_l1. */}
          <section aria-labelledby="genre-heading" className="mt-6">
            <h2 id="genre-heading" className="text-sm font-semibold uppercase tracking-wide text-ink">
              Genre landscape
            </h2>
            <GenreChart
              genres={genres}
              currentGenre={enrichment?.genre_l1 ?? summary!.latest.genre_l1}
              error={genreError}
            />
          </section>

          {/* Genre popularity over time — scoped by the same range toggle as the timeline above. */}
          <section aria-labelledby="genre-trend-heading" className="mt-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="genre-trend-heading" className="text-sm font-semibold uppercase tracking-wide text-ink">
                Genre trend
                <span className="ml-2 font-mono text-data font-normal normal-case text-ink-faint">
                  {rangeLabel(genreTrendRange)}
                </span>
              </h2>
              <div role="group" aria-label="Genre trend history range" className="flex flex-wrap gap-1">
                {HISTORY_RANGES.map((r) => (
                  <button
                    key={r.key}
                    type="button"
                    onClick={() => setGenreTrendRange(r.key)}
                    aria-pressed={genreTrendRange === r.key}
                    className={`border-hairline px-2.5 py-1 font-mono text-data tabular-nums ${
                      genreTrendRange === r.key
                        ? "border-rule-strong bg-paper-deep font-semibold text-ink"
                        : "border-transparent text-ink-faint hover:text-ink"
                    }`}
                  >
                    {rangeLabel(r.key)}
                  </button>
                ))}
              </div>
            </div>
            <GenreTrendChart range={genreTrendRange} />
          </section>
        </>
      )}
    </div>
  );
}

function rangeLabel(key: HistoryRangeKey): string {
  const labels: Record<HistoryRangeKey, string> = {
    "3h": "3 hours",
    "1d": "Daily",
    "3d": "3 days",
    "1w": "Weekly",
    "1mo": "Monthly",
  };
  return labels[key];
}

function GamePresence({ rows }: { rows: GameStatRow[] }) {
  const latestByCategory = new Map<string, GameStatRow>();
  for (const row of rows) {
    const latest = latestByCategory.get(row.chart_category);
    if (!latest || row.scraped_at > latest.scraped_at) latestByCategory.set(row.chart_category, row);
  }
  const presence = [...latestByCategory.values()].sort((a, b) =>
    a.chart_category.localeCompare(b.chart_category),
  );

  return (
    <section aria-labelledby="presence-heading" className="mt-6 border-hairline border-rule-strong bg-paper">
      <header className="border-b-hairline border-rule px-4 py-3">
        <h2 id="presence-heading" className="text-sm font-semibold uppercase tracking-wide text-ink">
          Latest observed chart presence
        </h2>
        <p className="mt-1 text-data text-ink-faint">
          Latest archived membership observation by category. Absence from a chart is not evidence that a game launched or shut down.
        </p>
      </header>
      {presence.length === 0 ? (
        <p className="p-4 text-data text-ink-faint">No chart-presence observations available.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-data">
            <thead>
              <tr className="border-b-hairline border-rule text-left text-ink-faint">
                <th scope="col" className="px-4 py-2 font-medium">Chart category</th>
                <th scope="col" className="px-4 py-2 text-right font-medium">Last observed players</th>
                <th scope="col" className="px-4 py-2 text-right font-medium">Observed at (UTC)</th>
              </tr>
            </thead>
            <tbody className="font-mono tabular-nums">
              {presence.map((row) => (
                <tr key={row.chart_category} className="border-b-hairline border-rule last:border-b-0">
                  <td className="px-4 py-2 text-ink-soft">
                    {CATEGORY_LABELS[row.chart_category as ChartCategory] ?? row.chart_category}
                  </td>
                  <td className="px-4 py-2 text-right text-ink">{formatCount(row.current_player_count)}</td>
                  <td className="px-4 py-2 text-right text-ink-faint">{formatUtcTime(row.scraped_at)} UTC</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function GameHeader({
  summary,
  enrichment,
  universeId,
}: {
  summary: GameSummary;
  enrichment: GameEnrichment | null;
  universeId: number;
}) {
  const ratio = likeRatio(summary.up, summary.down);
  const platformList = enrichment
    ? ([
        enrichment.desktop_enabled && "Desktop",
        enrichment.mobile_enabled && "Mobile",
        enrichment.tablet_enabled && "Tablet",
        enrichment.console_enabled && "Console",
      ].filter(Boolean) as string[])
    : [];
  return (
    <header className="border-hairline border-rule-strong bg-paper">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b-hairline border-rule-strong px-4 pb-2 pt-3">
        <h1 className="text-lg font-semibold text-ink" title={`Universe ${universeId}`}>
          {summary.latest.game_name}
        </h1>
        <span className="font-mono text-data tabular-nums text-ink-faint">
          {summary.categories.length} chart{summary.categories.length === 1 ? "" : "s"}:{" "}
          {summary.categories.map((c) => c.replace(/-/g, " ")).join(", ")}
        </span>
      </div>
      <dl className="grid grid-cols-2 gap-px bg-rule-strong sm:grid-cols-3 lg:grid-cols-6">
        <Stat label="Players now" value={formatCount(summary.latest.current_player_count)} />
        <Stat label="Peak (archived)" value={formatCount(summary.peak)} />
        <Stat label="Upvotes" value={formatCount(summary.up)} />
        <Stat label="Downvotes" value={formatCount(summary.down)} />
        <Stat label="Like ratio" value={ratio === null ? "—" : `${ratio}%`} />
        <Stat label="Maturity" value={summary.latest.content_maturity ?? "—"} />
        <Stat label="Genre" value={enrichment?.genre_l1 ?? summary.latest.genre_l1 ?? "—"} />
        <Stat label="Subgenre" value={enrichment?.genre_l2 ?? "—"} />
        <Stat label="Platforms" value={platformList.length > 0 ? platformList.join(", ") : "—"} />
        <Stat label="First observed" value={formatUtc(summary.firstSeen)} valueClass="font-mono text-data" />
        <Stat label="Last observed" value={formatUtc(summary.latest.scraped_at)} valueClass="font-mono text-data" />
        <Stat label="Universe ID" value={String(universeId)} valueClass="font-mono text-data" />
      </dl>
    </header>
  );
}

function Stat({
  label,
  value,
  valueClass,
}: {
  label: string;
  value: React.ReactNode;
  valueClass?: string;
}) {
  return (
    <div className="bg-paper px-4 py-2.5">
      <dt className="text-data uppercase tracking-wide text-ink-faint">{label}</dt>
      <dd className={`mt-0.5 text-data-lg font-medium text-ink ${valueClass ?? ""}`}>{value}</dd>
    </div>
  );
}

function GamePageSkeleton() {
  return (
    <div className="animate-pulse" aria-hidden>
      <div className="h-24 border-hairline border-rule-strong bg-rule" />
      <div className="mt-6 h-64 border-hairline border-rule-strong bg-rule" />
      <div className="mt-6 h-64 border-hairline border-rule-strong bg-rule" />
    </div>
  );
}
