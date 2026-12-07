"use client";

import { useEffect, useState } from "react";

import { DashboardHeader } from "@/components/dashboard/DashboardHeader";
import { SkeletonLines } from "@/components/Skeleton";
import { TeamFilters } from "@/components/team/TeamFilters";
import { TeamMemberDetailPanel } from "@/components/team/TeamMemberDetailPanel";
import { TeamTree } from "@/components/team/TeamTree";
import { fetchManagers } from "@/lib/teamActions";
import type { ManagerOption, TeamTreeNode } from "@/lib/types";
import { useTeamTree } from "@/lib/useTeamTree";

export default function TeamPage() {
  const [offset, setOffset] = useState(0);
  const { loading, error, indicators, attributes, indicatorId, setIndicatorId, attributeId, setAttributeId, tree, cycleLabel, refresh } =
    useTeamTree(offset);
  const [selected, setSelected] = useState<TeamTreeNode | null>(null);
  const [managers, setManagers] = useState<ManagerOption[]>([]);

  useEffect(() => {
    fetchManagers().then(setManagers).catch(() => setManagers([]));
  }, []);

  return (
    <div>
      <DashboardHeader userName="Minha Equipe" />

      {error && <p className="text-red-600 text-sm">{error}</p>}
      {loading && <SkeletonLines />}

      {!loading && !error && tree && (
        <>
          <TeamFilters
            indicators={indicators}
            indicatorId={indicatorId}
            onIndicatorChange={setIndicatorId}
            attributes={attributes}
            attributeId={attributeId}
            onAttributeChange={setAttributeId}
            cycleLabel={cycleLabel}
            offset={offset}
            onOffsetChange={setOffset}
          />

          {tree.root ? (
            <TeamTree root={tree.root} selectedId={selected?.id ?? null} onSelect={(node) => setSelected(node)} />
          ) : (
            <p className="text-sm text-muted">Sem dados disponíveis.</p>
          )}

          {selected && (
            <TeamMemberDetailPanel
              memberId={selected.id}
              memberName={selected.name}
              year={tree.year}
              month={tree.month}
              managers={managers}
              onClose={() => setSelected(null)}
              onReassigned={() => {
                setSelected(null);
                refresh();
              }}
            />
          )}
        </>
      )}

      <p className="mt-8 text-sm">
        <a href="/dashboard/team/results" className="text-brand underline">
          Ver tabela de resultados da equipe
        </a>
      </p>
    </div>
  );
}
