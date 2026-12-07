import type { DayEntry, TierConfig } from "@/lib/types";

export function MonthSparkline({
  days,
  tiers,
  width = 340,
  height = 90,
}: {
  days: DayEntry[];
  tiers: TierConfig[];
  width?: number;
  height?: number;
}) {
  if (days.length === 0) return null;
  const values = days.map((d) => d.result.hit);
  const min = Math.min(...values, 0);
  const max = Math.max(...values, 0.01);
  const range = max - min || 1;
  const step = width / Math.max(days.length - 1, 1);
  const y = (v: number) => height - 18 - ((v - min) / range) * (height - 30);

  const points = days.map((d, i) => ({ x: i * step, y: y(d.result.hit), day: d }));
  const linePath = points.map((p) => `${p.x},${p.y}`).join(" ");

  const colorFor = (groupIndex: number | null) => tiers.find((t) => t.tier_index === groupIndex)?.color_hex ?? "#3E7BFA";

  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="shrink-0">
      <rect x={0} y={height * 0.55} width={width} height={height * 0.22} fill="#f0f0ee" />
      <polyline points={linePath} fill="none" stroke="#4a90d9" strokeWidth={1.5} />
      {points.map((p, i) => {
        const color = colorFor(p.day.groupIndex);
        return (
          <circle
            key={i}
            cx={p.x}
            cy={p.y}
            r={2.6}
            fill={color}
            style={{ filter: `drop-shadow(0 0 3px ${color}bb)` }}
          />
        );
      })}
      <text x={0} y={height} fontSize={11} fill="#9a9a97">
        1
      </text>
      <text x={width / 2} y={height} fontSize={11} fill="#9a9a97" textAnchor="middle">
        15
      </text>
      <text x={width} y={height} fontSize={11} fill="#9a9a97" textAnchor="end">
        {days.length}
      </text>
    </svg>
  );
}
