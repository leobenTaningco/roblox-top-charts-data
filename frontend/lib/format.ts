/** Presentation-oriented formatting helpers (TypeScript formats; PostgreSQL aggregates). */

const numberFormatter = new Intl.NumberFormat("en-US");

/** 896659 → "896,659" */
export function formatCount(value: number): string {
  return numberFormatter.format(value);
}

/** Compact form for tight spaces: 896659 → "897K" (used in sparkline labels, chips). */
export function formatCompact(value: number): string {
  return new Intl.NumberFormat("en-US", {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(value);
}

/** Shorten long chart labels while keeping their full text available to the caller. */
export function truncateLabel(value: string, maxLength: number): string {
  if (value.length <= maxLength) return value;
  return `${value.slice(0, Math.max(0, maxLength - 1)).trimEnd()}…`;
}

/** Signed delta: 156040 → "+156,040", -23602 → "−23,602", null → "—". */
export function formatDelta(value: number | null): string {
  if (value === null) return "—";
  const sign = value > 0 ? "+" : value < 0 ? "−" : "±";
  return sign + numberFormatter.format(Math.abs(value));
}

/** Signed growth rate, one decimal: 11.1 → "+11.1%", -20 → "−20%", null → "—". */
export function formatGrowthRate(value: number | null): string {
  if (value === null) return "—";
  const rounded = Math.round(value * 10) / 10;
  if (rounded === 0) return "±0%";
  const sign = rounded > 0 ? "+" : "−";
  return `${sign}${Math.abs(rounded).toLocaleString("en-US", { maximumFractionDigits: 1 })}%`;
}

/** Upvote/downvote ratio as a percentage of total votes; null when no votes at all. */
export function likeRatio(upvotes: number, downvotes: number): number | null {
  const total = upvotes + downvotes;
  if (total === 0) return null;
  return Math.round((upvotes / total) * 100);
}

/** ISO timestamp → "Dec 21, 15:00 UTC". */
export function formatUtc(timestamp: string): string {
  const d = new Date(timestamp);
  const month = d.toLocaleString("en-US", { month: "short", timeZone: "UTC" });
  const day = d.getUTCDate();
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mm = String(d.getUTCMinutes()).padStart(2, "0");
  return `${month} ${day}, ${hh}:${mm} UTC`;
}

/** Format chart ticks at a cadence appropriate to the selected history window. */
export function formatGenreAxisDate(timestamp: number, range: string): string {
  const date = new Date(timestamp);
  const month = date.toLocaleString("en-US", { month: "short", timeZone: "UTC" });
  const day = date.getUTCDate();
  const clock = `${String(date.getUTCHours()).padStart(2, "0")}:${String(date.getUTCMinutes()).padStart(2, "0")}`;
  if (range === "3h" || range === "1d") return `${month} ${String(day).padStart(2, "0")} ${clock}`;
  if (range === "3d") return `${month} ${day} ${clock}`;
  if (range === "1w") {
    const weekday = date.toLocaleString("en-US", { weekday: "short", timeZone: "UTC" });
    return `${weekday}, ${month} ${day} ${clock}`;
  }
  if (range === "1mo") {
    const year = date.getUTCFullYear();
    return `${month} ${year}`;
  }
  return `${month} ${String(day).padStart(2, "0")} ${clock}`;
}

/** ISO timestamp → "15:00" (UTC clock time, for dense stamp lines). */
export function formatUtcTime(timestamp: string): string {
  const d = new Date(timestamp);
  return `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
}

/** ISO timestamp → full UTC date and clock time, retaining available seconds. */
export function formatUtcDateTime(timestamp: string): string {
  return new Date(timestamp).toISOString().replace("T", " ").replace("Z", " UTC");
}

/** Plain-text content maturity label → short badge text. */
export function maturityBadge(maturity: string | null): string {
  if (!maturity) return "—";
  const m = maturity.toLowerCase();
  if (m.includes("minimal")) return "Minimal";
  if (m.includes("mild")) return "Mild";
  if (m.includes("moderate")) return "Moderate";
  if (m.includes("restricted")) return "17+";
  return maturity;
}

/** Relative age of a snapshot: "23 min ago", "6 h ago", "3 d ago". */
export function ageOf(timestamp: string, now: Date = new Date()): string {
  const seconds = Math.max(0, (now.getTime() - new Date(timestamp).getTime()) / 1000);
  if (seconds < 90) return "just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 90) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 36) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  return `${days} d ago`;
}

/** A category is stale when its latest snapshot is older than ~2× the 2h cadence. */
export const STALE_THRESHOLD_MS = 5 * 60 * 60 * 1000;

export function isStale(timestamp: string, now: Date = new Date()): boolean {
  return now.getTime() - new Date(timestamp).getTime() > STALE_THRESHOLD_MS;
}
