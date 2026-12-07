"use client";

import { useMemo, useState } from "react";

import { DashboardHeader } from "@/components/dashboard/DashboardHeader";
import { DayBar } from "@/components/dashboard/DayBar";
import { FocusRow } from "@/components/dashboard/FocusRow";
import { ResultTabs } from "@/components/dashboard/ResultTabs";
import { SkeletonLines } from "@/components/Skeleton";
import { useKpiResultados } from "@/lib/useKpiResultados";
import type { DayEntry } from "@/lib/types";

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function formatUpdated(dateIso: string): string {
  const [, month, day] = dateIso.split("-");
  return `Atualizado em ${day}/${month}`;
}

export default function DayPage() {
  const [selectedDate, setSelectedDate] = useState(todayIso());
  const { loading, error, status, results, tiersByIndicator } = useKpiResultados(0);

  const rows = useMemo(
    () =>
      results.map((r) => {
        const day = r.days?.find((d) => d.date === selectedDate);
        const entry: DayEntry = day ?? {
          date: selectedDate,
          result: r.result,
          earned: r.earned,
          maxToEarn: r.maxToEarn,
          groupIndex: r.groupIndex,
        };
        const tier = (tiersByIndicator[r.indicator._id] ?? []).find((t) => t.tier_index === entry.groupIndex);
        return { indicator: r.indicator, entry, tier, fallback: !day };
      }),
    [results, selectedDate, tiersByIndicator]
  );

  const focus = rows.filter((r) => r.entry.result.hit < 1);
  const good = rows.filter((r) => r.entry.result.hit >= 1);

  const renderRow = (r: (typeof rows)[number], i: number) => (
    <div key={r.indicator._id} className="stagger-in" style={{ "--stagger-index": i } as React.CSSProperties}>
      <FocusRow
        name={r.indicator.name}
        updatedLabel={r.fallback ? "Total do período" : formatUpdated(r.entry.date)}
        indicatorId={r.indicator._id}
        groupIndex={r.entry.groupIndex}
        tiers={tiersByIndicator[r.indicator._id] ?? []}
        chart={<DayBar hit={r.entry.result.hit} color={r.tier?.color_hex ?? "#9ca3af"} />}
        valueTop={
          <>
            {Math.round(r.entry.earned)} | <span className="font-data">{Math.round(r.entry.maxToEarn)}</span>
          </>
        }
        valueBottom={`${r.entry.result.resultFormated} | ${r.entry.result.goalFormated}`}
      />
    </div>
  );

  return (
    <div>
      <DashboardHeader
        userName={status?.name ?? ""}
        rightSlot={
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="font-data border border-mist rounded-full px-3 py-1 text-sm bg-surface text-ink"
          />
        }
      />
      <ResultTabs />

      {error && <p className="text-red-600 text-sm">{error}</p>}
      {loading && <SkeletonLines />}

      {!loading && !error && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-x-12">
          <div>
            <h2 className="text-xs uppercase tracking-widest text-info font-semibold mb-4">
              Foco de evolução
            </h2>
            {focus.length === 0 && <p className="text-sm text-muted mb-6">Sem dados disponíveis</p>}
            {focus.map(renderRow)}
          </div>
          <div>
            <h2 className="text-xs uppercase tracking-widest text-info font-semibold mb-4">No alvo</h2>
            {good.length === 0 && <p className="text-sm text-muted mb-6">Sem dados disponíveis</p>}
            {good.map(renderRow)}
          </div>
        </div>
      )}
    </div>
  );
}
