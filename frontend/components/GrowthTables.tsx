"use client";

import Link from "next/link";
import type { GenreGameGrowth, GenreMarketGrowth } from "@/lib/queries";
import { formatDelta } from "@/lib/format";
import type { HistoryRangeKey } from "@/lib/types";

const LABELS: Record<HistoryRangeKey, string> = {
  "3h": "3 hours",
  "1d": "Daily",
  "3d": "3 days",
  "1w": "Weekly",
  "1mo": "Monthly",
};

interface GameGrowthByGenreTableProps {
  range: HistoryRangeKey;
  groups: GenreGameGrowth[];
  isLoading: boolean;
}

export function GameGrowthByGenreTable({
  range,
  groups,
  isLoading,
}: GameGrowthByGenreTableProps) {
  return (
    <section className="space-y-4" aria-labelledby="game-growth-by-genre-title">
      <h2 id="game-growth-by-genre-title" className="text-sm font-medium text-ink">
        Game growth by genre — {LABELS[range]}
      </h2>
      {isLoading ? (
        <div aria-live="polite" className="p-4 text-ink-faint">
          Loading growth data…
        </div>
      ) : groups.length === 0 ? (
        <div className="p-4 text-ink-faint">
          No game growth data available for {LABELS[range]} range.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-data">
            <caption className="sr-only">
              Top game player growth by genre for {LABELS[range]}
            </caption>
            <thead>
              <tr className="border-b-hairline border-rule-strong text-left text-ink-faint">
                <th scope="col" className="px-4 py-2 font-medium">Game Name</th>
                <th scope="col" className="px-4 py-2 text-right font-medium">Player Growth</th>
              </tr>
            </thead>
            {groups.map((group) => (
              <tbody key={group.genre_l1} className="font-mono tabular-nums">
                <tr className="border-b-hairline border-rule-strong bg-paper-deep">
                  <th scope="rowgroup" colSpan={2} className="px-4 py-2 text-left font-sans font-medium text-ink">
                    {group.genre_l1}
                  </th>
                </tr>
                {group.games.map((game) => (
                  <tr
                    key={game.universe_id}
                    className="border-b-hairline border-rule last:border-b-0"
                  >
                    <td className="px-4 py-2 font-sans text-ink">
                      <Link
                        href={`/games/${game.universe_id}`}
                        className="text-ink no-underline hover:text-accent hover:underline"
                      >
                        {game.game_name}
                      </Link>
                    </td>
                    <td className={`px-4 py-2 text-right ${game.player_delta > 0 ? "text-gain" : game.player_delta < 0 ? "text-loss" : "text-ink"}`}>
                      {formatDelta(game.player_delta)}
                    </td>
                  </tr>
                ))}
              </tbody>
            ))}
          </table>
        </div>
      )}
    </section>
  );
}

interface GenreGrowthTableProps {
  range: HistoryRangeKey;
  genres: GenreMarketGrowth[];
  isLoading: boolean;
}

export function GenreGrowthTable({ range, genres, isLoading }: GenreGrowthTableProps) {
  return (
    <section className="space-y-4" aria-labelledby="genre-growth-table-title">
      <h2 id="genre-growth-table-title" className="text-sm font-medium text-ink">
        Genre player growth — {LABELS[range]}
      </h2>
      {isLoading ? (
        <div aria-live="polite" className="p-4 text-ink-faint">
          Loading growth data…
        </div>
      ) : genres.length === 0 ? (
        <div className="p-4 text-ink-faint">
          No genre growth data available for {LABELS[range]} range.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-data">
            <caption className="sr-only">
              Genre player growth for {LABELS[range]}
            </caption>
            <thead>
              <tr className="border-b-hairline border-rule-strong text-left text-ink-faint">
                <th scope="col" className="px-4 py-2 font-medium">Genre</th>
                <th scope="col" className="px-4 py-2 text-right font-medium">Player Growth</th>
              </tr>
            </thead>
            <tbody className="font-mono tabular-nums">
              {genres.map((genre) => (
                <tr
                  key={genre.genre_l1}
                  className="border-b-hairline border-rule last:border-b-0"
                >
                  <th scope="row" className="px-4 py-2 text-left font-sans font-medium text-ink">
                    {genre.genre_l1}
                  </th>
                  <td className={`px-4 py-2 text-right ${genre.player_delta > 0 ? "text-gain" : genre.player_delta < 0 ? "text-loss" : "text-ink"}`}>
                    {formatDelta(genre.player_delta)}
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
