"use client";

import { useEffect, useState } from "react";

import { CategoryIcon, categoryVisual } from "@/components/dashboard/IndicatorRow";
import { backendFetch } from "@/lib/api";
import { addTeamNote, correctResult, fetchTeamMember, listTeamNotes, reassignManager } from "@/lib/teamActions";
import type { ManagerOption, TeamMemberResponse, TeamNoteData, TierConfig } from "@/lib/types";

const selectClass = "border rounded-md px-2 py-1.5 bg-surface border-mist text-sm";
const inputClass = "border rounded-md px-2 py-1 bg-surface border-mist text-sm w-28";

export function TeamMemberDetailPanel({
  memberId,
  memberName,
  year,
  month,
  managers,
  onClose,
  onReassigned,
}: {
  memberId: string;
  memberName: string;
  year: number;
  month: number;
  managers: ManagerOption[];
  onClose: () => void;
  onReassigned: () => void;
}) {
  const [data, setData] = useState<TeamMemberResponse | null>(null);
  const [tiersByIndicator, setTiersByIndicator] = useState<Record<number, TierConfig[]>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [notes, setNotes] = useState<TeamNoteData[]>([]);
  const [noteDraft, setNoteDraft] = useState("");
  const [reassignTarget, setReassignTarget] = useState("");
  const [correcting, setCorrecting] = useState<{ indicatorId: number; date: string; result: string; goal: string } | null>(
    null
  );
  const [actionError, setActionError] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const memberData = await fetchTeamMember(memberId, year, month);
      setData(memberData);
      const tiersEntries = await Promise.all(
        memberData.data.results.map(
          async (r) => [r.indicator._id, await backendFetch<TierConfig[]>(`/indicators/${r.indicator._id}/tiers`)] as const
        )
      );
      setTiersByIndicator(Object.fromEntries(tiersEntries));
      setNotes(await listTeamNotes(memberId));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setExpandedId(null);
    setReassignTarget("");
    setCorrecting(null);
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [memberId, year, month]);

  async function handleReassign() {
    if (!reassignTarget) return;
    setActionError(null);
    try {
      await reassignManager(memberId, reassignTarget);
      onReassigned();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : String(err));
    }
  }

  async function handleSaveCorrection() {
    if (!correcting) return;
    setActionError(null);
    try {
      await correctResult(memberId, correcting.indicatorId, correcting.date, Number(correcting.result), Number(correcting.goal));
      setCorrecting(null);
      await load();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : String(err));
    }
  }

  async function handleAddNote() {
    if (!noteDraft.trim()) return;
    setActionError(null);
    try {
      const created = await addTeamNote(memberId, year, month, noteDraft.trim());
      setNotes((prev) => [created, ...prev]);
      setNoteDraft("");
    } catch (err) {
      setActionError(err instanceof Error ? err.message : String(err));
    }
  }

  return (
    <div className="mt-4 rounded-xl border border-mist bg-surface p-5 flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <h3 className="font-display text-lg font-semibold text-ink">{memberName}</h3>
        <button onClick={onClose} className="text-sm text-muted hover:text-ink">
          Fechar
        </button>
      </div>

      {loading && <p className="text-sm text-muted">Carregando...</p>}
      {error && <p className="text-sm text-red-600">{error}</p>}

      {!loading && data && (
        <div className="flex flex-col gap-2">
          {data.data.results.length === 0 && <p className="text-sm text-muted">Sem dados neste ciclo.</p>}
          {data.data.results.map((r) => {
            const visual = categoryVisual(r.indicator._id, r.groupIndex, tiersByIndicator[r.indicator._id] ?? []);
            return (
              <div key={r.indicator._id} className="border-b border-mist last:border-b-0 pb-2">
                <div className="grid grid-cols-[auto_1fr_auto_auto] items-center gap-4 py-2">
                  <CategoryIcon color={visual.color} label={visual.label} />
                  <span className="font-medium text-sm">{r.indicator.name}</span>
                  <div className="text-right">
                    <div className="text-ink">{r.result.resultFormated}</div>
                    <div className="text-xs text-muted">Meta: {r.result.goalFormated}</div>
                  </div>
                  <button
                    className="text-xs text-brand underline"
                    onClick={() => setExpandedId(expandedId === r.indicator._id ? null : r.indicator._id)}
                  >
                    {expandedId === r.indicator._id ? "Ocultar" : "Ver Detalhes"}
                  </button>
                </div>
                {expandedId === r.indicator._id && r.days && (
                  <div className="overflow-x-auto mt-2">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="text-info uppercase text-[10px] tracking-wide">
                          <th className="text-left py-1">Dia</th>
                          <th className="text-right py-1">Resultado</th>
                          <th className="text-right py-1">Meta</th>
                          <th className="text-right py-1">Corrigir</th>
                        </tr>
                      </thead>
                      <tbody>
                        {r.days.map((day) => (
                          <tr key={day.date} className="border-t border-mist">
                            <td className="py-1">{day.date}</td>
                            <td className="text-right">{day.result.resultFormated}</td>
                            <td className="text-right">{day.result.goalFormated}</td>
                            <td className="text-right">
                              <button
                                className="text-brand underline"
                                onClick={() =>
                                  setCorrecting({
                                    indicatorId: r.indicator._id,
                                    date: day.date,
                                    result: String(day.result.result),
                                    goal: String(day.result.goal),
                                  })
                                }
                              >
                                editar
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {correcting && (
        <div className="rounded-lg border border-mist p-3 flex flex-col gap-2">
          <h4 className="text-xs uppercase tracking-wide text-info font-semibold">
            Corrigir resultado — {correcting.date}
          </h4>
          <div className="flex gap-2 items-center flex-wrap">
            <input
              className={inputClass}
              value={correcting.result}
              onChange={(e) => setCorrecting({ ...correcting, result: e.target.value })}
              placeholder="Resultado"
            />
            <input
              className={inputClass}
              value={correcting.goal}
              onChange={(e) => setCorrecting({ ...correcting, goal: e.target.value })}
              placeholder="Meta"
            />
            <button onClick={handleSaveCorrection} className="px-3 py-1 rounded-md bg-brand text-white text-sm">
              Salvar
            </button>
            <button onClick={() => setCorrecting(null)} className="text-sm text-muted">
              Cancelar
            </button>
          </div>
        </div>
      )}

      <div className="rounded-lg border border-mist p-3 flex flex-col gap-2">
        <h4 className="text-xs uppercase tracking-wide text-info font-semibold">Reatribuir gestor</h4>
        <div className="flex gap-2 items-center flex-wrap">
          <select className={`${selectClass} flex-1`} value={reassignTarget} onChange={(e) => setReassignTarget(e.target.value)}>
            <option value="">Selecione um gestor...</option>
            {managers.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
          <button onClick={handleReassign} className="px-3 py-1.5 rounded-md bg-brand text-white text-sm">
            Reatribuir
          </button>
        </div>
      </div>

      <div className="rounded-lg border border-mist p-3 flex flex-col gap-3">
        <h4 className="text-xs uppercase tracking-wide text-info font-semibold">Notas de feedback</h4>
        <div className="flex gap-2">
          <textarea
            className="border rounded-md px-2 py-1.5 bg-surface border-mist text-sm flex-1"
            rows={2}
            value={noteDraft}
            onChange={(e) => setNoteDraft(e.target.value)}
            placeholder="Registrar uma observação sobre este ciclo..."
          />
          <button onClick={handleAddNote} className="px-3 py-1.5 rounded-md bg-brand text-white text-sm self-start">
            Salvar
          </button>
        </div>
        <div className="flex flex-col gap-2">
          {notes.length === 0 && <p className="text-xs text-muted">Nenhuma nota ainda.</p>}
          {notes.map((note) => (
            <div key={note.id} className="text-sm border-b border-mist last:border-b-0 pb-2">
              <p className="text-ink">{note.body}</p>
              <p className="text-xs text-muted">
                {note.author_name} · {new Date(note.created_at).toLocaleDateString("pt-BR")}
              </p>
            </div>
          ))}
        </div>
      </div>

      {actionError && <p className="text-sm text-red-600">{actionError}</p>}
    </div>
  );
}
