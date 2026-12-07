import type { TierConfig } from "./types";

/** Generalizes a common hardcoded 90/65/50 thresholds: looks up the tenant's own
 * configured tier bands instead. `pctPoints` is 0-100 (percentage points), matching how
 * IndicatorTier.hit_min/hit_max are stored. Assumes `tiers` sorted ascending by tier_index
 * (0 = best tier). */
export function tierFromPct(pctPoints: number, tiers: TierConfig[]): TierConfig | null {
  return tiers.find((t) => t.active && pctPoints >= t.hit_min && pctPoints <= t.hit_max) ?? null;
}

export function nextBetterTier(current: TierConfig, tiers: TierConfig[]): TierConfig | null {
  const sorted = [...tiers].sort((a, b) => a.tier_index - b.tier_index);
  const idx = sorted.findIndex((t) => t.id === current.id);
  if (idx <= 0) return null;
  return sorted[idx - 1];
}

export function levelMessage(current: TierConfig | null): string {
  if (!current) return "";
  return `Você está no nível ${current.label}!`;
}
