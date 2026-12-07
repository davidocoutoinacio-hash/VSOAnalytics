"use client";

import { CategoryIcon } from "@/components/dashboard/IndicatorRow";
import type { TeamTreeNode } from "@/lib/types";

export function TeamNodeCard({
  node,
  isRoot,
  selected,
  onSelect,
}: {
  node: TeamTreeNode;
  isRoot?: boolean;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={`flex flex-col items-center gap-1.5 p-3 rounded-xl border transition-colors w-28 shrink-0 ${
        selected ? "border-brand bg-brand-tint" : "border-mist bg-surface hover:bg-paper"
      }`}
    >
      <CategoryIcon color={node.tier?.color_hex ?? "var(--muted)"} label={node.tier?.label ?? null} />
      <span className="text-xs font-medium text-ink text-center truncate w-full">{node.name}</span>
      {node.tier?.label && <span className="text-[10px] text-muted">{node.tier.label}</span>}
      {isRoot && node.hierarchy_level_name && (
        <span className="text-[10px] text-info uppercase tracking-wide">{node.hierarchy_level_name}</span>
      )}
    </button>
  );
}
