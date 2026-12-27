import Link from "next/link";
import { CATEGORY_LABELS, type ChartCategory } from "@/lib/types";
import type { EnrichmentStatus, GameEnrichment } from "@/lib/types";
import { formatCount, formatUtcTime } from "@/lib/format";
import { DeltaBadge } from "@/components/DeltaBadge";
import { GameEnrichmentSummary } from "@/components/GameEnrichmentSummary";

/** One movers row, scoped to its category and comparison time. */
export interface MoverRow {
  universe_id: number;
  game_name: string;
  category: ChartCategory;
  current_player_count: number;
  player_delta: number;
  /** Snapshot the comparison was made against (this category's previous snapshot). */
  compared_at: string;
  /** Latest category snapshot used for the current player count. */
  current_at: string;
  entered: boolean;
  enrichment: GameEnrichment | null;
  enrichment_status: EnrichmentStatus;
}

function formatRelativeChange(baseline: number, absoluteChange: number): string {
  if (baseline <= 0) return "N/A · baseline zero";
  const percent = (absoluteChange / baseline) * 100;
  return `${percent > 0 ? "+" : ""}${percent.toFixed(1)}%`;
}

export interface PresenceRow {
  universe_id: number;
  game_name: string;
  category: ChartCategory;
  current_player_count: number;
  observed_at: string;
  enrichment: GameEnrichment | null;
  enrichment_status: EnrichmentStatus;
}

export interface ExitRow {
  universe_id: number;
  game_name: string;
  category: ChartCategory;
  genre_l1: string | null;
  last_player_count: number;
  absent_at: string;
  previous_at: string | null;
}

/**
 * Movers since last snapshot — the "what changed" table on Overview.
 * Every row names its category and comparison basis; categories are never
 * assumed to share snapshot timestamps.
 */
export function MoversTable({
  rows,
  entrants = [],
  exits = [],
  loading,
  error,
}: {
  rows: MoverRow[] | null;
  entrants?: PresenceRow[];
  exits?: ExitRow[];
  loading: boolean;
  error?: string | null;
}) {
  return (
    <section aria-labelledby="movers-heading" className="border-hairline border-rule-strong bg-paper">
      <header className="flex items-baseline justify-between border-b-hairline border-rule-strong px-4 pb-2 pt-3">
        <h2 id="movers-heading" className="text-sm font-semibold uppercase tracking-wide">
          Movement and presence changes
        </h2>
        <span className="text-data text-ink-faint">Category-local observed comparisons</span>
      </header>
      <p className="border-b-hairline border-rule px-4 py-2 text-data text-ink-faint">
        Entrants and exits are chart-presence events, not launches, shutdowns, or zero-to-current growth.
      </p>

      {error ? (
        <div className="p-4">
          <p className="text-data-lg font-medium text-loss">Couldn’t load movers.</p>
          <p className="mt-1 text-data text-ink-soft">{error}</p>
        </div>
      ) : loading || rows === null ? (
        <div className="p-4" aria-hidden>
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="mb-2 flex gap-3">
              <div className="h-4 w-24 animate-pulse bg-rule" />
              <div className="h-4 flex-1 animate-pulse bg-rule" style={{ maxWidth: `${85 - i * 5}%` }} />
              <div className="h-4 w-16 animate-pulse bg-rule" />
              <div className="h-4 w-14 animate-pulse bg-rule" />
            </div>
          ))}
        </div>
      ) : rows.length === 0 && entrants.length === 0 && exits.length === 0 ? (
        <p className="p-4 text-data text-ink-soft">
          No continuing-player movement or category-presence changes observed in the latest pair.
        </p>
      ) : (
        <div className="grid divide-y divide-rule-strong lg:grid-cols-3 lg:divide-x lg:divide-y-0">
          <div className="min-w-0">
            <h3 className="border-b-hairline border-rule px-4 py-2 text-data font-semibold uppercase tracking-wide text-gain">
              Entrants <span className="ml-1 font-mono tabular-nums">{entrants.length}</span>
            </h3>
            {entrants.length > 8 && (
              <p className="px-4 pt-2 text-xs text-ink-faint">
                Showing 8 of {entrants.length}; full entry lists are available on each category chart.
              </p>
            )}
            {entrants.length === 0 ? (
              <p className="p-4 text-data text-ink-faint">No category entries observed.</p>
            ) : (
              <ul className="divide-y divide-rule">
                {entrants.slice(0, 8).map((row) => (
                  <li key={`${row.category}-${row.universe_id}`} className="flex justify-between gap-2 px-4 py-2">
                    <div className="min-w-0">
                      <Link href={`/games/${row.universe_id}`} className="block truncate text-data text-ink no-underline hover:text-accent">
                        {row.game_name}
                      </Link>
                      <span className="text-data text-ink-faint">{CATEGORY_LABELS[row.category]}</span>
                      <span className="block text-data text-ink-faint">
                        Presence entry · observed {row.observed_at ? `${formatUtcTime(row.observed_at)} UTC` : "time unavailable"}
                      </span>
                    </div>
                    <span className="shrink-0 font-mono text-data tabular-nums">
                      {formatCount(row.current_player_count)} observed players
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="min-w-0">
            <h3 className="border-b-hairline border-rule px-4 py-2 text-data font-semibold uppercase tracking-wide text-ink">
              Top continuing changes <span className="ml-1 font-mono tabular-nums">{rows.length}</span>
            </h3>
            <p className="px-4 pt-2 text-xs text-ink-faint">
              Sorted by absolute player-count change; up to 12 games are shown.
            </p>
            {rows.length === 0 ? (
              <p className="p-4 text-data text-ink-faint">No continuing-game movement available.</p>
            ) : (
              <div className="overflow-x-auto">
              <table className="w-full min-w-[700px] border-collapse text-data">
          <thead>
            <tr className="border-b-hairline border-rule-strong text-left text-data uppercase tracking-wide text-ink-faint">
              <th scope="col" className="px-3 py-2 font-semibold">Game</th>
              <th scope="col" className="px-3 py-2 font-semibold">Category</th>
              <th scope="col" className="px-3 py-2 text-right font-semibold">Prior players</th>
              <th scope="col" className="px-3 py-2 text-right font-semibold">Current players</th>
              <th scope="col" className="px-3 py-2 text-right font-semibold">Absolute change</th>
              <th scope="col" className="px-3 py-2 text-right font-semibold">Relative change</th>
              <th scope="col" className="px-3 py-2 text-right font-semibold">Prior observed (UTC)</th>
              <th scope="col" className="px-3 py-2 text-right font-semibold">Current observed (UTC)</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={`${row.category}-${row.universe_id}`} className="border-b-hairline border-rule hover:bg-paper-deep">
                <td className="px-3 py-2">
                  <div>
                    <Link
                      href={`/games/${row.universe_id}`}
                      className="block max-w-[16rem] truncate text-ink no-underline hover:text-accent hover:underline"
                      title={row.game_name}
                    >
                      {row.game_name}
                    </Link>
                  </div>
                </td>
                <td className="px-3 py-2 text-ink-faint">{CATEGORY_LABELS[row.category]}</td>
                <td className="px-3 py-2 text-right font-mono tabular-nums">
                  {formatCount(row.current_player_count - row.player_delta)}
                </td>
                <td className="px-3 py-2 text-right font-mono tabular-nums">
                  {formatCount(row.current_player_count)}
                </td>
                <td className="px-3 py-2 text-right">
                  <DeltaBadge delta={row.player_delta} />
                </td>
                <td className="px-3 py-2 text-right font-mono tabular-nums">
                  {formatRelativeChange(row.current_player_count - row.player_delta, row.player_delta)}
                </td>
                <td className="px-3 py-2 text-right font-mono tabular-nums text-ink-faint">
                  {formatUtcTime(row.compared_at)} UTC
                </td>
                <td className="px-3 py-2 text-right font-mono tabular-nums text-ink-faint">
                  {formatUtcTime(row.current_at)} UTC
                </td>
              </tr>
            ))}
          </tbody>
              </table>
              </div>
            )}
          </div>
          <div className="min-w-0">
            <h3 className="border-b-hairline border-rule px-4 py-2 text-data font-semibold uppercase tracking-wide text-loss">
              Exits <span className="ml-1 font-mono tabular-nums">{exits.length}</span>
            </h3>
            {exits.length > 8 && (
              <p className="px-4 pt-2 text-xs text-ink-faint">
                Showing 8 of {exits.length}; full exit lists are available on each category chart.
              </p>
            )}
            {exits.length === 0 ? (
              <p className="p-4 text-data text-ink-faint">No category exits observed.</p>
            ) : (
              <ul className="divide-y divide-rule">
                {exits.slice(0, 8).map((row) => (
                  <li key={`${row.category}-${row.universe_id}`} className="flex justify-between gap-2 px-4 py-2">
                    <div className="min-w-0">
                      <Link href={`/games/${row.universe_id}`} className="block truncate text-data text-ink no-underline hover:text-accent">
                        {row.game_name}
                      </Link>
                      <span className="text-data text-ink-faint">{CATEGORY_LABELS[row.category]}</span>
                      <span className="block text-data text-ink-faint">
                        Presence exit · absent at {row.absent_at ? `${formatUtcTime(row.absent_at)} UTC` : "time unavailable"}
                      </span>
                      {row.previous_at && (
                        <span className="block text-data text-ink-faint">
                          Previous observed: {formatUtcTime(row.previous_at)} UTC
                        </span>
                      )}
                    </div>
                    <span className="shrink-0 text-right">
                      <span className="block font-mono text-data tabular-nums">{formatCount(row.last_player_count)}</span>
                      <span className="block text-data text-ink-faint">last observed players</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
