"use client";

import { CalendarIcon } from "@/components/icons";

export function CycleNavigator({
  label,
  offset,
  onOffsetChange,
}: {
  label: string;
  offset: number;
  onOffsetChange: (offset: number) => void;
}) {
  return (
    <div className="flex items-center gap-1.5 text-brand">
      <button
        onClick={() => onOffsetChange(offset + 1)}
        aria-label="Ciclo anterior"
        className="w-5 h-5 flex items-center justify-center opacity-50 hover:opacity-100 transition-opacity"
      >
        ‹
      </button>
      <CalendarIcon />
      <span className="whitespace-nowrap">{label || "…"}</span>
      <button
        onClick={() => onOffsetChange(Math.max(0, offset - 1))}
        aria-label="Próximo ciclo"
        disabled={offset === 0}
        className="w-5 h-5 flex items-center justify-center opacity-50 hover:opacity-100 transition-opacity disabled:opacity-15"
      >
        ›
      </button>
    </div>
  );
}
