"use client";

import { CycleNavigator } from "@/components/dashboard/CycleNavigator";
import type { AttributeOption, IndicatorConfig } from "@/lib/types";

const selectClass = "border rounded-md px-2 py-1.5 bg-surface border-mist text-sm";

export function TeamFilters({
  indicators,
  indicatorId,
  onIndicatorChange,
  attributes,
  attributeId,
  onAttributeChange,
  cycleLabel,
  offset,
  onOffsetChange,
}: {
  indicators: IndicatorConfig[];
  indicatorId: number | null;
  onIndicatorChange: (id: number) => void;
  attributes: AttributeOption[];
  attributeId: string;
  onAttributeChange: (id: string) => void;
  cycleLabel: string;
  offset: number;
  onOffsetChange: (offset: number) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-3 mb-4">
      <select className={selectClass} value={indicatorId ?? ""} onChange={(e) => onIndicatorChange(Number(e.target.value))}>
        {indicators.map((ind) => (
          <option key={ind.id} value={ind.id}>
            {ind.name}
          </option>
        ))}
      </select>
      <select className={selectClass} value={attributeId} onChange={(e) => onAttributeChange(e.target.value)}>
        {attributes.map((attr) => (
          <option key={attr.id} value={attr.id}>
            {attr.id === "-1" ? "Todos os atributos" : `${attr.name}: ${attr.value}`}
          </option>
        ))}
      </select>
      <CycleNavigator label={cycleLabel} offset={offset} onOffsetChange={onOffsetChange} />
    </div>
  );
}
