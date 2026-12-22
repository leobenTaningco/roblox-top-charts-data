import { formatDelta } from "@/lib/format";

/**
 * Movement glyph + signed delta — the Chart Wall signature.
 * ▲ gains, ▼ losses, — when no comparison exists. Color never appears
 * without meaning; zero movement stays ink.
 */
export function DeltaBadge({ delta, className = "" }: { delta: number | null; className?: string }) {
  if (delta === null) {
    return <span className={`font-mono text-data text-ink-faint ${className}`}>—</span>;
  }
  if (delta === 0) {
    return <span className={`font-mono text-data text-ink-soft ${className}`}>±0</span>;
  }
  const up = delta > 0;
  return (
    <span className={`font-mono text-data font-semibold tabular-nums ${up ? "text-gain" : "text-loss"} ${className}`}>
      <span aria-hidden className="mr-0.5">{up ? "▲" : "▼"}</span>
      {formatDelta(delta).replace(/^[+−±]/, "")}
      <span className="sr-only">{up ? " up" : " down"}</span>
    </span>
  );
}
