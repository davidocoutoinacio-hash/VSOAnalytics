"use client";

import { useMemo, useState } from "react";

import { DashboardHeader } from "@/components/dashboard/DashboardHeader";
import { CycleNavigator } from "@/components/dashboard/CycleNavigator";
import { FocusRow } from "@/components/dashboard/FocusRow";
import { ResultTabs } from "@/components/dashboard/ResultTabs";
import { WeekBars } from "@/components/dashboard/WeekBars";
import { SkeletonLines } from "@/components/Skeleton";
import { useKpiResultados } from "@/lib/useKpiResultados";
import type { DayEntry, IndicatorFull } from "@/lib/types";

function formatUpdated(dateIso: string): string {
  const [, month, day] = dateIso.split("-");
  return `Atualizado em ${day}/${month}`;
}

/** Slots for Sunday..Saturday of the week containing the indicator's last data date, filled from
 * `days[]` where available (null for days without a record, rendered as a gray bar). */
function weekSlots(days: DayEntry[]): (DayEntry | null)[] {
  if (days.length === 0) return Array(7).fill(null);
  const lastDate = new Date(`${days[days.length - 1].date}T00:00:00Z`);
  const sunday = new Date(lastDate);
  sunday.setUTCDate(sunday.getUTCDate() - sunday.getUTCDay());
  const byDate = new Map(days.map((d) => [d.date, d]));

  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(sunday);
    d.setUTCDate(d.getUTCDate() + i);
    return byDate.get(d.toISOString().slice(0, 10)) ?? null;
  });
}

export default function WeekPage() {
  const [offset, setOffset] = useState(0);
  const { loading, error, status, results, tiersByIndicator, cycleLabel } = useKpiResultados(offset);

  const focus = results.filter((r) => r.result.hit < 1);
  const good = results.filter((r) => r.result.hit >= 1);

  const renderRow = (r: IndicatorFull, i: number) => {
    const slots = weekSlots(r.days ?? []);
    const last = (r.days ?? []).at(-1);
    return (
      <div key={r.indicator._id} className="stagger-in" style={{ "--stagger-index": i } as React.CSSProperties}>
        <FocusRow
          name={r.indicator.name}
          updatedLabel={last ? formatUpdated(last.date) : ""}
          indicatorId={r.indicator._id}
          groupIndex={r.groupIndex}
          tiers={tiersByIndicator[r.indicator._id] ?? []}
          chart={<WeekBars days={slots} tiers={tiersByIndicator[r.indicator._id] ?? []} />}
          valueTop={
            <>
              {Math.round(r.earned)} | <span className="font-data">{Math.round(r.maxToEarn)}</span>
            </>
          }
          valueBottom={`${r.result.resultFormated} | ${r.result.goalFormated}`}
        />
      </div>
    );
  };

  const focusWithData = useMemo(() => focus.filter((r) => (r.days ?? []).length > 0), [focus]);
  const goodWithData = useMemo(() => good.filter((r) => (r.days ?? []).length > 0), [good]);

  return (
    <div>
      <DashboardHeader
        userName={status?.name ?? ""}
        rightSlot={<CycleNavigator label={cycleLabel} offset={offset} onOffsetChange={setOffset} />}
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
            {focusWithData.length === 0 && <p className="text-sm text-muted mb-6">Sem dados disponíveis</p>}
            {focusWithData.map(renderRow)}
          </div>
          <div>
            <h2 className="text-xs uppercase tracking-widest text-info font-semibold mb-4">No alvo</h2>
            {goodWithData.length === 0 && <p className="text-sm text-muted mb-6">Sem dados disponíveis</p>}
            {goodWithData.map(renderRow)}
          </div>
        </div>
      )}
    </div>
  );
}
