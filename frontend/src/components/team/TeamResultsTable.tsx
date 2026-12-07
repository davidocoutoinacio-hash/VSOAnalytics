"use client";

import type { TeamResultsResponse, TierConfig } from "@/lib/types";

export function TeamResultsTable({
  data,
  tiersByIndicator,
}: {
  data: TeamResultsResponse;
  tiersByIndicator: Record<number, TierConfig[]>;
}) {
  if (data.members.length === 0) {
    return <p className="text-sm text-muted">Nenhum liderado ainda.</p>;
  }

  return (
    <div className="overflow-x-auto rounded-xl border border-mist">
      <table className="w-full text-sm border-collapse">
        <thead>
          <tr className="bg-paper text-info uppercase text-[11px] tracking-wide">
            <th className="text-left py-3 px-4 sticky left-0 bg-paper">Nome</th>
            {data.indicators.map((ind) => (
              <th key={ind.id} className="text-right py-3 px-4 whitespace-nowrap">
                {ind.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.members.map((member) => (
            <tr key={member.user_id} className="border-t border-mist">
              <td className="py-3 px-4 font-medium text-ink sticky left-0 bg-surface whitespace-nowrap">{member.name}</td>
              {data.indicators.map((ind) => {
                const entry = member.indicators.find((e) => e.indicator._id === ind.id);
                if (!entry) {
                  return (
                    <td key={ind.id} className="text-right py-3 px-4 text-muted">
                      —
                    </td>
                  );
                }
                const tier = (tiersByIndicator[ind.id] ?? []).find((t) => t.tier_index === entry.groupIndex);
                const color = tier?.color_hex ?? entry.tier_color_hex ?? "var(--muted)";
                return (
                  <td key={ind.id} className="text-right py-3 px-4 whitespace-nowrap">
                    <span
                      className="inline-flex flex-col items-end px-2 py-1 rounded-md"
                      style={{ background: `${color}1a`, color }}
                    >
                      <span className="font-medium">{entry.result.resultFormated}</span>
                      <span className="text-[10px] opacity-80">Meta: {entry.result.goalFormated}</span>
                    </span>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
