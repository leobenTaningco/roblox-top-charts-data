import { truncateLabel } from "@/lib/format";
import { tokens } from "@/lib/tokens";

/** Recharts category-axis tick with a compact display and the complete accessible label. */
export function ChartCategoryTick({
  x = 0,
  y = 0,
  payload,
  maxLength = 18,
}: {
  x?: number;
  y?: number;
  payload?: { value?: string | number };
  maxLength?: number;
}) {
  const label = String(payload?.value ?? "");
  return (
    <g>
      <title>{label}</title>
      <text
        x={x}
        y={y}
        textAnchor="end"
        dominantBaseline="central"
        fill={tokens.colors.inkSoft}
        fontSize={11}
        aria-label={label}
      >
        {truncateLabel(label, maxLength)}
      </text>
    </g>
  );
}
