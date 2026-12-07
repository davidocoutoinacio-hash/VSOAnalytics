import type { ReactNode } from "react";

import { CoinIcon, TargetIcon, TierIcon } from "@/components/icons";
import type { IndicatorFull, TierConfig } from "@/lib/types";

// Bright fallback palette (same hex values as --cat-* in globals.css) used only when an indicator
// has no current tier yet (no groupIndex for this cycle/day). Once it has one, that tier's own
// color_hex takes over -- each indicator's symbol matches its own actual current level, not a
// fixed rotation by indicator id.
const FALLBACK_COLORS = ["#f2884b", "#5ac8fa", "#ffc933", "#22d3ee"];
const NO_DATA_COLOR = "#b8b8b5";

export interface CategoryVisual {
  color: string;
  /** Current tier's label (drives which glyph TierIcon renders), or null when there's no current
   * tier yet -- CategoryIcon falls back to a plain sparkle for that case. */
  label: string | null;
}

export function categoryVisual(indicatorId: number, groupIndex: number | null, tiers: TierConfig[]): CategoryVisual {
  const tier = tiers.find((t) => t.tier_index === groupIndex);
  if (tier) return { color: tier.color_hex, label: tier.label };
  return {
    color: tiers.length > 0 ? NO_DATA_COLOR : FALLBACK_COLORS[indicatorId % FALLBACK_COLORS.length],
    label: null,
  };
}

export function CategoryIcon({ color, label }: { color: string; label: string | null }) {
  return (
    <span
      className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 text-white"
      style={{
        background: `radial-gradient(circle at 32% 28%, rgba(255,255,255,0.65), rgba(255,255,255,0) 55%), ${color}`,
        boxShadow: `0 0 0 4px ${color}29, 0 3px 10px 0 ${color}99`,
      }}
    >
      {label ? (
        <TierIcon shape={label} className="w-4 h-4" />
      ) : (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth={1.8}>
          <path d="M12 2l1.5 4.5L18 8l-4.5 1.5L12 14l-1.5-4.5L6 8l4.5-1.5L12 2Z" />
        </svg>
      )}
    </span>
  );
}

export function IndicatorRow({
  item,
  tiers,
  showTarget = false,
  sparkline,
}: {
  item: IndicatorFull;
  tiers: TierConfig[];
  showTarget?: boolean;
  sparkline?: ReactNode;
}) {
  const visual = categoryVisual(item.indicator._id, item.groupIndex, tiers);

  return (
    <div className="grid grid-cols-[auto_1fr_auto_auto] items-center gap-4 py-4 px-2 -mx-2 rounded-lg border-b border-mist last:border-b-0 transition-colors hover:bg-paper">
      <CategoryIcon color={visual.color} label={visual.label} />

      <div className="min-w-0 flex items-center gap-1.5">
        <span className="font-medium truncate">{item.indicator.name}</span>
        {showTarget && <TargetIcon className="text-brand shrink-0" />}
      </div>

      {sparkline}

      <div className="flex items-start gap-10 text-right">
        <div>
          <div className="text-xl text-ink">{item.result.resultFormated}</div>
          <div className="text-xs text-muted">Meta: {item.result.goalFormated}</div>
        </div>
        <div className="min-w-[64px]">
          <div className="text-xl flex items-center gap-1 justify-end" style={{ color: "var(--brand)" }}>
            <CoinIcon />
            {Math.round(item.earned)}
          </div>
          <div className="text-xs text-muted">Total: {Math.round(item.maxToEarn)}</div>
        </div>
      </div>
    </div>
  );
}
