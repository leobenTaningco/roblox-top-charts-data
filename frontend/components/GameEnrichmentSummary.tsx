import type { EnrichmentStatus, GameEnrichment } from "@/lib/types";

const platforms = [
  ["Desktop", "desktop_enabled"],
  ["Mobile", "mobile_enabled"],
  ["Tablet", "tablet_enabled"],
  ["Console", "console_enabled"],
] as const;

export function GameEnrichmentSummary({
  enrichment,
  status,
}: {
  enrichment: GameEnrichment | null;
  status: EnrichmentStatus;
}) {
  if (status === "pending") {
    return <span className="block truncate text-data text-ink-faint">Enrichment pending</span>;
  }
  if (status === "unavailable" || !enrichment) {
    return <span className="block truncate text-data text-ink-faint">Enrichment unavailable</span>;
  }

  const genres = [enrichment.genre_l1, enrichment.genre_l2].filter(Boolean).join(" / ");
  const hasPlatformData = platforms.some(([, field]) => enrichment[field] !== null);
  if (!genres && !hasPlatformData) {
    return <span className="block truncate text-data text-ink-faint">Enrichment unavailable</span>;
  }

  const enabledPlatforms = platforms
    .filter(([, field]) => enrichment[field] === true)
    .map(([label]) => label);
  const allPlatformsKnown = platforms.every(([, field]) => enrichment[field] !== null);
  const platformSummary = enabledPlatforms.length > 0
    ? `${enabledPlatforms.join(", ")}${allPlatformsKnown ? "" : " (partial)"}`
    : allPlatformsKnown
    ? "none enabled"
    : "unknown";
  const summary = `Genre: ${genres || "unknown"} · Platforms: ${platformSummary}`;

  return (
    <span className="block truncate text-data text-ink-faint" title={summary}>
      {summary}
    </span>
  );
}
