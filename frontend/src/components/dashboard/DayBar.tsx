export function DayBar({ hit, color, width = 200 }: { hit: number; color: string; width?: number }) {
  const pct = (Math.min(Math.max(hit, 0), 1.3) / 1.3) * 100;
  return (
    <div className="h-2 rounded-full bg-mist overflow-hidden" style={{ width }}>
      <div
        className="h-full rounded-full transition-all"
        style={{ width: `${pct}%`, backgroundColor: color, boxShadow: `0 0 6px ${color}bb` }}
      />
    </div>
  );
}
