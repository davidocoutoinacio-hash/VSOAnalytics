"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";

import { SkeletonLines } from "@/components/Skeleton";
import { backendFetch } from "@/lib/api";
import type { IndicatorConfig } from "@/lib/types";

interface SimulateResult {
  result: number;
  goal: number;
  hit: number;
  resultFormated: string;
  goalFormated: string;
  tier_label: string | null;
  tier_color_hex: string | null;
  tier_index: number | null;
}

export default function EditIndicatorPage() {
  const { id } = useParams<{ id: string }>();
  const [indicator, setIndicator] = useState<IndicatorConfig | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const [simInput, setSimInput] = useState({ original_result: 0, original_goal: 100 });
  const [simResult, setSimResult] = useState<SimulateResult | null>(null);
  const [simError, setSimError] = useState<string | null>(null);

  useEffect(() => {
    backendFetch<IndicatorConfig[]>("/indicators").then((all) => {
      const found = all.find((i) => String(i.id) === id);
      setIndicator(found ?? null);
    });
  }, [id]);

  async function save() {
    if (!indicator) return;
    setSaving(true);
    setMessage(null);
    try {
      const { id: indId, ...body } = indicator;
      const updated = await backendFetch<IndicatorConfig>(`/indicators/${indId}`, {
        method: "PUT",
        body: JSON.stringify(body),
      });
      setIndicator(updated);
      setMessage("Salvo com sucesso.");
    } catch (err) {
      setMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  }

  async function simulate() {
    setSimError(null);
    setSimResult(null);
    try {
      const res = await backendFetch<SimulateResult>(`/indicators/${id}/simulate`, {
        method: "POST",
        body: JSON.stringify(simInput),
      });
      setSimResult(res);
    } catch (err) {
      setSimError(err instanceof Error ? err.message : String(err));
    }
  }

  if (!indicator) return <SkeletonLines />;

  const inputClass = "border rounded-md px-3 py-2 bg-surface border-mist w-full";

  return (
    <div className="max-w-lg flex flex-col gap-8">
      <div className="flex flex-col gap-4">
        <h1 className="font-display text-lg font-semibold">{indicator.name}</h1>

        <label className="flex flex-col gap-1 text-sm">
          Nome
          <input className={inputClass} value={indicator.name} onChange={(e) => setIndicator({ ...indicator, name: e.target.value })} />
        </label>

        <label className="flex flex-col gap-1 text-sm">
          Estratégia de normalização
          <select
            className={inputClass}
            value={indicator.normalization_strategy}
            onChange={(e) => setIndicator({ ...indicator, normalization_strategy: e.target.value })}
          >
            <option value="simple_ratio">Razão simples (recomendado)</option>
            <option value="legacy_factor">Fatores legados (experimental)</option>
          </select>
        </label>

        {indicator.normalization_strategy === "legacy_factor" && (
          <div className="grid grid-cols-4 gap-2">
            {(["factor_f0", "factor_f1", "factor_f2", "factor_f3"] as const).map((key) => (
              <label key={key} className="flex flex-col gap-1 text-xs">
                {key}
                <input
                  type="number"
                  className={inputClass}
                  value={indicator[key] ?? ""}
                  onChange={(e) => setIndicator({ ...indicator, [key]: e.target.value === "" ? null : Number(e.target.value) })}
                />
              </label>
            ))}
          </div>
        )}

        <label className="flex flex-col gap-1 text-sm">
          Moedas máximas por ciclo
          <input
            type="number"
            className={inputClass}
            value={indicator.max_coins}
            onChange={(e) => setIndicator({ ...indicator, max_coins: Number(e.target.value) })}
          />
        </label>

        {message && <p className="text-sm">{message}</p>}
        <button
          onClick={save}
          disabled={saving}
          className="w-fit px-6 py-2 rounded-md bg-brand text-white disabled:opacity-50"
        >
          {saving ? "Salvando…" : "Salvar"}
        </button>
      </div>

      <div className="rounded-lg border border-mist p-4 flex flex-col gap-3">
        <h2 className="font-medium text-sm">Simular fórmula</h2>
        <p className="text-xs opacity-60">
          Informe um resultado/meta brutos e veja como ficaria o resultado normalizado e a faixa (tier)
          resultante, sem precisar lançar um dado real.
        </p>
        <div className="flex gap-3">
          <label className="flex flex-col gap-1 text-xs flex-1">
            Resultado bruto
            <input
              type="number"
              className={inputClass}
              value={simInput.original_result}
              onChange={(e) => setSimInput({ ...simInput, original_result: Number(e.target.value) })}
            />
          </label>
          <label className="flex flex-col gap-1 text-xs flex-1">
            Meta bruta
            <input
              type="number"
              className={inputClass}
              value={simInput.original_goal}
              onChange={(e) => setSimInput({ ...simInput, original_goal: Number(e.target.value) })}
            />
          </label>
        </div>
        <button onClick={simulate} className="w-fit px-4 py-1.5 rounded-md text-sm border border-mist">
          Simular
        </button>
        {simError && <p className="text-red-600 text-sm">{simError}</p>}
        {simResult && (
          <div className="text-sm flex items-center gap-3">
            <span>
              {simResult.resultFormated} / {simResult.goalFormated} (hit {(simResult.hit * 100).toFixed(1)}%)
            </span>
            {simResult.tier_label && (
              <span
                className="px-2 py-0.5 rounded-full text-white text-xs"
                style={{ backgroundColor: simResult.tier_color_hex ?? "#999" }}
              >
                {simResult.tier_label}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
