"use client";

import { useState } from "react";

import { DashboardHeader } from "@/components/dashboard/DashboardHeader";
import { CycleNavigator } from "@/components/dashboard/CycleNavigator";
import { FocusRow } from "@/components/dashboard/FocusRow";
import { MonthSparkline } from "@/components/dashboard/MonthSparkline";
import { ResultTabs } from "@/components/dashboard/ResultTabs";
import { SkeletonLines } from "@/components/Skeleton";
import { useKpiResultados } from "@/lib/useKpiResultados";

function formatUpdated(dateIso: string): string {
  const [, month, day] = dateIso.split("-");
  return `Atualizado até ${day}/${month}`;
}

export default function MonthPage() {
  const [offset, setOffset] = useState(0);
  const { loading, error, status, results, tiersByIndicator, cycleLabel } = useKpiResultados(offset);

  const focus = results.filter((r) => r.result.hit < 1);
  const good = results.filter((r) => r.result.hit >= 1);

  const renderRow = (r: (typeof results)[number], i: number) => (
    <div key={r.indicator._id} className="stagger-in" style={{ "--stagger-index": i } as React.CSSProperties}>
      <FocusRow
        name={r.indicator.name}
        updatedLabel={formatUpdated(r.lastDate)}
        indicatorId={r.indicator._id}
        groupIndex={r.groupIndex}
        tiers={tiersByIndicator[r.indicator._id] ?? []}
        chart={<MonthSparkline days={r.days ?? []} tiers={tiersByIndicator[r.indicator._id] ?? []} />}
        valueTop={
          <>
            {Math.round(r.earned)} | <span className="font-data">{Math.round(r.maxToEarn)}</span>
          </>
        }
        valueBottom={`${r.result.resultFormated} | ${r.result.goalFormated}`}
      />
    </div>
  );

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
