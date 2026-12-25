export interface GameSearchResult {
  universe_id: number;
  game_name: string;
  current_player_count: number;
  scraped_at: string;
}

export function normalizeGameSearchQuery(value: string): string {
  return value.trim().slice(0, 80);
}

export function rankGameSearchResults(
  rows: GameSearchResult[],
  query: string,
  limit = 8,
): GameSearchResult[] {
  const normalizedQuery = query.trim().toLowerCase();
  if (!normalizedQuery || limit <= 0) return [];

  const byUniverseId = new Map<number, GameSearchResult>();
  for (const row of rows) {
    if (!row.game_name.toLowerCase().includes(normalizedQuery)) continue;
    const existing = byUniverseId.get(row.universe_id);
    if (
      !existing ||
      row.scraped_at > existing.scraped_at ||
      (row.scraped_at === existing.scraped_at &&
        row.current_player_count > existing.current_player_count)
    ) {
      byUniverseId.set(row.universe_id, row);
    }
  }

  return [...byUniverseId.values()]
    .sort((a, b) => {
      const aStartsWith = a.game_name.toLowerCase().startsWith(normalizedQuery);
      const bStartsWith = b.game_name.toLowerCase().startsWith(normalizedQuery);
      return (
        Number(bStartsWith) - Number(aStartsWith) ||
        b.current_player_count - a.current_player_count ||
        a.game_name.localeCompare(b.game_name)
      );
    })
    .slice(0, limit);
}

export function gameSearchHref(universeId: number): string {
  return `/games/${universeId}`;
}
