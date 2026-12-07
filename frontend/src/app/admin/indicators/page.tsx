"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { backendFetch } from "@/lib/api";
import type { IndicatorConfig } from "@/lib/types";

const EMPTY: Omit<IndicatorConfig, "id"> = {
  name: "",
  description: "",
  format: 3,
  decimal_places: 2,
  compound: false,
  normalization_strategy: "simple_ratio",
  factor_f0: null,
  factor_f1: null,
  factor_f2: null,
  factor_f3: null,
  max_coins: 0,
  sort_order: 0,
  visible_home: true,
  active: true,
};

const FORMAT_LABELS: Record<number, string> = { 1: "Percentual", 3: "Inteiro", 4: "Hora" };

export default function IndicatorsPage() {
  const [indicators, setIndicators] = useState<IndicatorConfig[]>([]);
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState(EMPTY);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    const data = await backendFetch<IndicatorConfig[]>("/indicators");
    setIndicators(data);
  }

  useEffect(() => {
    load();
  }, []);

  async function create() {
    setError(null);
    try {
      await backendFetch<IndicatorConfig>("/indicators", { method: "POST", body: JSON.stringify(draft) });
      setDraft(EMPTY);
      setCreating(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  const inputClass = "border rounded-md px-2 py-1.5 bg-surface border-mist text-sm";

  return (
    <div className="max-w-3xl flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <h1 className="font-display text-lg font-semibold">Indicadores</h1>
        <button
          onClick={() => setCreating((c) => !c)}
          className="text-sm px-3 py-1.5 rounded-md bg-brand text-white"
        >
          {creating ? "Cancelar" : "Novo indicador"}
        </button>
      </div>

      {creating && (
        <div className="rounded-lg border border-mist p-4 flex flex-col gap-3">
          <div className="flex gap-3">
            <input
              placeholder="Nome"
              className={`${inputClass} flex-1`}
              value={draft.name}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
            />
            <select
              className={inputClass}
              value={draft.format}
              onChange={(e) => setDraft({ ...draft, format: Number(e.target.value) })}
            >
              <option value={3}>Inteiro</option>
              <option value={1}>Percentual</option>
              <option value={4}>Hora</option>
            </select>
          </div>
          <div className="flex gap-3 items-center">
            <label className="text-sm flex items-center gap-2">
              Estratégia
              <select
                className={inputClass}
                value={draft.normalization_strategy}
                onChange={(e) => setDraft({ ...draft, normalization_strategy: e.target.value })}
              >
                <option value="simple_ratio">Razão simples (recomendado)</option>
                <option value="legacy_factor">Fatores legados (experimental)</option>
              </select>
            </label>
            <label className="text-sm flex items-center gap-2">
              Moedas máx./ciclo
              <input
                type="number"
                className={`${inputClass} w-24`}
                value={draft.max_coins}
                onChange={(e) => setDraft({ ...draft, max_coins: Number(e.target.value) })}
              />
            </label>
          </div>
          {error && <p className="text-red-600 text-sm">{error}</p>}
          <button onClick={create} className="w-fit px-4 py-1.5 rounded-md bg-brand text-white text-sm">
            Criar
          </button>
        </div>
      )}

      <div className="rounded-xl border border-mist divide-y divide-mist">
        {indicators.length === 0 && <p className="p-4 text-sm opacity-60">Nenhum indicador ainda.</p>}
        {indicators.map((ind) => (
          <div key={ind.id} className="flex items-center justify-between p-4">
            <div>
              <div className="font-medium">{ind.name}</div>
              <div className="text-xs opacity-60">
                {FORMAT_LABELS[ind.format]} · máx {ind.max_coins} moedas/ciclo · {ind.normalization_strategy}
              </div>
            </div>
            <div className="flex gap-3 text-sm">
              <Link href={`/admin/indicators/${ind.id}`} className="underline">
                Editar
              </Link>
              <Link href={`/admin/indicators/${ind.id}/tiers`} className="underline">
                Faixas
              </Link>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
