import Link from "next/link";
import { CATEGORY_HUES } from "@/lib/tokens";
import { CATEGORY_LABELS, type ChartCategory, type ExitedGame, type RankedGame } from "@/lib/types";
import { formatCount, formatUtcTime, isStale } from "@/lib/format";
import { DeltaBadge } from "@/components/DeltaBadge";
import { GameEnrichmentSummary } from "@/components/GameEnrichmentSummary";

/**
 * One Overview category panel: a numbered chart listing.
 *
 * Rows are ordered by current player count (derived order — not Roblox's
 * official rank; that value is not stored). Deltas compare against the same
 * category's previous snapshot, never an assumed cross-category timestamp.
 */
export function CategoryPanel({
  category,
  games,
  snapshotTime,
  previousTime,
  exited,
  error,
}: {
  category: ChartCategory;
  games: RankedGame[] | null;
  snapshotTime: string | null;
  previousTime: string | null;
  exited?: ExitedGame[];
  error?: string | null;
}) {
  const hue = CATEGORY_HUES[category];
  return (
    <section
      aria-labelledby={`panel-${category}`}
      className="flex min-w-0 flex-col border-hairline border-rule-strong bg-paper"
    >
      {/* Panel slug: category identity, snapshot stamp, stale flag when the category lags. */}
      <header className="border-b-hairline border-rule-strong px-4 pb-2 pt-3">
        <div className="flex items-baseline justify-between gap-2">
          <h2 id={`panel-${category}`} className="text-sm font-semibold uppercase tracking-wide leading-tight">
            <Link
              href={`/charts/${category}`}
              className="no-underline hover:underline"
              style={{ color: hue }}
            >
              {CATEGORY_LABELS[category]}
            </Link>
          </h2>
          {snapshotTime && (
            <span
              className={`font-mono text-data tabular-nums ${isStale(snapshotTime) ? "font-semibold text-loss" : "text-ink-faint"}`}
            >
              {formatUtcTime(snapshotTime)} UTC
              {isStale(snapshotTime) ? " · delayed" : ""}
            </span>
          )}
        </div>
        {snapshotTime && (
          <p className="mt-1 text-data text-ink-faint">
            Player count is concurrent players observed at this snapshot.{" "}
            {previousTime
              ? `Δ compares with this category's previous snapshot at ${formatUtcTime(previousTime)} UTC.`
              : "No previous category snapshot is available for Δ."}
            {" "}Positions are derived from player counts, not Roblox&apos;s official rank.
          </p>
        )}
      </header>

      {/* States: error, empty, loaded */}
      {error ? (
        <PanelError category={category} message={error} />
      ) : games === null ? (
        <PanelSkeleton />
      ) : games.length === 0 ? (
        <PanelEmpty category={category} />
      ) : (
        <PanelList category={category} games={games} hue={hue} />
      )}

      {/* Entered/exited: movement between this category's last two snapshots. */}
      {games !== null && !error && (games.some((g) => g.entered) || (exited?.length ?? 0) > 0) && (
        <div className="flex flex-wrap items-center gap-1.5 border-t-hairline border-rule px-4 py-1.5">
          {games.some((g) => g.entered) && (
            <span className="border-hairline border-rule-strong bg-paper-deep px-1.5 py-0.5 text-data font-semibold text-gain">
              ▲ {games.filter((g) => g.entered).length} entered
            </span>
          )}
          {(exited?.length ?? 0) > 0 && (
            <span
              className="border-hairline border-rule-strong bg-paper-deep px-1.5 py-0.5 text-data font-semibold text-loss"
              title={exited!
                .slice(0, 20)
                .map((e) => e.game_name)
                .join(", ")}
            >
              ▼ {exited!.length} exited
            </span>
          )}
          {exited!.length > 0 && exited!.length <= 3 && (
            <span className="text-data text-ink-faint">
              exited: {exited!.map((e) => e.game_name).join(", ")}
            </span>
          )}
        </div>
      )}

      <footer className="mt-auto border-t-hairline border-rule px-4 py-2">
        <Link
          href={`/charts/${category}`}
          className="text-data font-semibold text-ink-soft no-underline hover:text-accent hover:underline"
        >
          Full chart →
        </Link>
      </footer>
    </section>
  );
}

function PanelList({ category, games, hue }: { category: ChartCategory; games: RankedGame[]; hue: string }) {
  return (
    <ol className="flex-1">
      {games.slice(0, 10).map((game) => (
        <li
          key={game.universe_id}
          className="border-b-hairline border-rule px-4 py-1.5 last:border-b-0 hover:bg-paper-deep"
        >
          <div className="flex items-baseline gap-2.5">
            <span className="w-6 shrink-0 text-right font-mono text-data-lg tabular-nums text-ink-faint">
              {game.position}
            </span>
            <div className="min-w-0 flex-1">
              <Link
                href={`/games/${game.universe_id}`}
                className="block truncate text-data-lg text-ink no-underline hover:text-accent hover:underline"
                title={game.game_name}
              >
                {game.game_name}
              </Link>
              <GameEnrichmentSummary
                enrichment={game.enrichment}
                status={game.enrichment_status}
              />
            </div>
            <span className="shrink-0 font-mono text-data-lg font-semibold tabular-nums text-ink">
              {formatCount(game.current_player_count)}
            </span>
            <span className="w-20 shrink-0 text-right">
              <DeltaBadge delta={game.player_delta} />
            </span>
          </div>
        </li>
      ))}
      <li className="px-4 py-1.5 text-data text-ink-faint" style={{ borderLeft: `3px solid ${hue}` }}>
        <Link href={`/charts/${category}`} className="no-underline hover:underline">
          …and more on the full chart
        </Link>
      </li>
    </ol>
  );
}

function PanelSkeleton() {
  return (
    <div className="flex-1 p-4" aria-hidden>
      {Array.from({ length: 10 }).map((_, i) => (
        <div key={i} className="mb-2 flex items-center gap-2.5">
          <div className="h-4 w-6 animate-pulse bg-rule" />
          <div className="h-4 flex-1 animate-pulse bg-rule" style={{ maxWidth: `${90 - i * 4}%` }} />
          <div className="h-4 w-16 animate-pulse bg-rule" />
          <div className="h-4 w-14 animate-pulse bg-rule" />
        </div>
      ))}
    </div>
  );
}

function PanelError({ category, message }: { category: ChartCategory; message: string }) {
  return (
    <div className="flex-1 p-4">
      <p className="text-data-lg font-medium text-loss">
        Couldn’t load {CATEGORY_LABELS[category]}.
      </p>
      <p className="mt-1 text-data text-ink-soft">{message}</p>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="mt-2 border-hairline border-rule-strong bg-ground px-3 py-1.5 text-data font-semibold hover:bg-paper-deep"
      >
        Retry
      </button>
    </div>
  );
}

function PanelEmpty({ category }: { category: ChartCategory }) {
  return (
    <div className="flex-1 p-4">
      <p className="text-data-lg font-medium text-ink">
        No {CATEGORY_LABELS[category]} data yet.
      </p>
      <p className="mt-1 text-data text-ink-soft">
        This category has no snapshots in the archive.
      </p>
    </div>
  );
}
