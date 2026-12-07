"use client";

import { useState } from "react";

import { CycleNavigator } from "@/components/dashboard/CycleNavigator";
import { DashboardHeader } from "@/components/dashboard/DashboardHeader";
import { SkeletonLines } from "@/components/Skeleton";
import { TeamResultsTable } from "@/components/team/TeamResultsTable";
import { useTeamResults } from "@/lib/useTeamResults";

export default function TeamResultsPage() {
  const [offset, setOffset] = useState(0);
  const { loading, error, data, tiersByIndicator, cycleLabel } = useTeamResults(offset);

  return (
    <div>
      <DashboardHeader
        userName="Resultados da Equipe"
        rightSlot={<CycleNavigator label={cycleLabel} offset={offset} onOffsetChange={setOffset} />}
      />

      {error && <p className="text-red-600 text-sm">{error}</p>}
      {loading && <SkeletonLines />}

      {!loading && !error && data && <TeamResultsTable data={data} tiersByIndicator={tiersByIndicator} />}

      <p className="mt-8 text-sm">
        <a href="/dashboard/team" className="text-brand underline">
          Voltar para Minha Equipe
        </a>
      </p>
    </div>
  );
}
