import type { DayEntry, TierConfig } from "@/lib/types";

const WEEKDAY_LETTERS = ["D", "S", "T", "Q", "Q", "S", "S"]; // Dom Seg Ter Qua Qui Sex Sab

export function WeekBars({
  days,
  tiers,
  width = 260,
  height = 130,
}: {
  days: (DayEntry | null)[]; // 7 entries, Sunday..Saturday, null = no data
  tiers: TierConfig[];
  width?: number;
  height?: number;
}) {
  const barWidth = 8;
  const gap = (width - barWidth * 7) / 6;
  const maxBarHeight = height - 24;
  const goalY = height - 24 - maxBarHeight * (1 / 1.3);

  const colorFor = (groupIndex: number | null) => tiers.find((t) => t.tier_index === groupIndex)?.color_hex;

  return (
    <div>
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
        <line x1={0} y1={goalY} x2={width} y2={goalY} stroke="#d8d8d5" strokeWidth={1} />
        {days.map((day, i) => {
          const x = i * (barWidth + gap);
          const hasData = day !== null;
          const clamped = hasData ? Math.min(Math.max(day!.result.hit, 0), 1.3) : 1.3;
          const barHeight = hasData ? (clamped / 1.3) * maxBarHeight : maxBarHeight;
          const color = hasData ? colorFor(day!.groupIndex) ?? "#9ca3af" : "#e2e2df";
          return (
            <rect
              key={i}
              x={x}
              y={height - 24 - barHeight}
              width={barWidth}
              height={barHeight}
              rx={barWidth / 2}
              fill={color}
              style={hasData ? { filter: `drop-shadow(0 0 4px ${color}99)` } : undefined}
            />
          );
        })}
      </svg>
      <div className="flex text-[11px] text-muted" style={{ width }}>
        {WEEKDAY_LETTERS.map((letter, i) => (
          <span key={i} style={{ width: barWidth + gap }} className="text-center -ml-1 first:ml-0">
            {letter}
          </span>
        ))}
      </div>
    </div>
  );
}
