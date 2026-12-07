import type { ReactNode } from "react";

import { CategoryIcon, categoryVisual } from "@/components/dashboard/IndicatorRow";
import type { TierConfig } from "@/lib/types";

export function FocusRow({
  name,
  updatedLabel,
  indicatorId,
  groupIndex,
  tiers,
  chart,
  valueTop,
  valueBottom,
}: {
  name: string;
  updatedLabel: string;
  indicatorId: number;
  groupIndex: number | null;
  tiers: TierConfig[];
  chart: ReactNode;
  valueTop: ReactNode;
  valueBottom: ReactNode;
}) {
  const visual = categoryVisual(indicatorId, groupIndex, tiers);

  return (
    <div className="flex items-center gap-6 py-6 border-b border-mist last:border-b-0 flex-wrap">
      <div className="flex items-center gap-3 w-52 shrink-0">
        <CategoryIcon color={visual.color} label={visual.label} />
        <div className="min-w-0">
          <div className="font-medium text-sm truncate">{name}</div>
          <div className="text-xs text-muted">{updatedLabel}</div>
        </div>
      </div>
      <div className="flex-1 min-w-[200px]">{chart}</div>
      <div className="text-right text-sm shrink-0 w-32">
        <div className="text-ink">{valueTop}</div>
        <div className="text-muted mt-0.5">{valueBottom}</div>
      </div>
    </div>
  );
}
