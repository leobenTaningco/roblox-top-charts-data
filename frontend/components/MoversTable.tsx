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
  entered: boolean;
  enrichment: GameEnrichment | null;
  enrichment_status: EnrichmentStatus;
}

/**
 * Movers since last snapshot — the "what changed" table on Overview.
 * Every row names its category and comparison basis; categories are never
 * assumed to share snapshot timestamps.
 */
export function MoversTable({
  rows,
  loading,
  error,
}: {
  rows: MoverRow[] | null;
  loading: boolean;
  error?: string | null;
}) {
  return (
    <section aria-labelledby="movers-heading" className="border-hairline border-rule-strong bg-paper">
      <header className="flex items-baseline justify-between border-b-hairline border-rule-strong px-4 pb-2 pt-3">
        <h2 id="movers-heading" className="text-sm font-semibold uppercase tracking-wide">
          Movers since last snapshot
        </h2>
        <span className="text-data text-ink-faint">vs each category’s previous 2-hourly scrape</span>
      </header>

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
      ) : rows.length === 0 ? (
        <p className="p-4 text-data text-ink-soft">
          No movement since the last snapshot — every count held within the archive’s smallest
          resolution.
        </p>
      ) : (
        <div className="overflow-x-auto">
        <table className="w-full border-collapse text-data-lg">
          <thead>
            <tr className="border-b-hairline border-rule-strong text-left text-data uppercase tracking-wide text-ink-faint">
              <th scope="col" className="px-4 py-2 font-semibold">Chart</th>
              <th scope="col" className="px-4 py-2 font-semibold">Game</th>
              <th scope="col" className="px-4 py-2 text-right font-semibold">Players</th>
              <th scope="col" className="px-4 py-2 text-right font-semibold">Change</th>
              <th scope="col" className="hidden px-4 py-2 text-right font-semibold sm:table-cell">Since</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={`${row.category}-${row.universe_id}`} className="border-b-hairline border-rule hover:bg-paper-deep">
                <td className="px-4 py-1.5 text-data text-ink-faint">{CATEGORY_LABELS[row.category]}</td>
                <td className="px-4 py-1.5">
                  {row.entered && (
                    <span className="mr-1.5 inline-block border-hairline border-gain px-1 py-0.5 font-mono text-data font-semibold uppercase tracking-wide text-gain">
                      New
                    </span>
                  )}
                  <div>
                    <Link
                      href={`/games/${row.universe_id}`}
                      className="block max-w-[28rem] truncate text-ink no-underline hover:text-accent hover:underline"
                      title={row.game_name}
                    >
                      {row.game_name}
                    </Link>
                    <GameEnrichmentSummary
                      enrichment={row.enrichment}
                      status={row.enrichment_status}
                    />
                  </div>
                </td>
                <td className="px-4 py-1.5 text-right font-mono tabular-nums">{formatCount(row.current_player_count)}</td>
                <td className="px-4 py-1.5 text-right">
                  <DeltaBadge delta={row.player_delta} />
                </td>
                <td className="hidden px-4 py-1.5 text-right font-mono text-data tabular-nums text-ink-faint sm:table-cell">
                  {formatUtcTime(row.compared_at)} UTC
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      )}
    </section>
  );
}
