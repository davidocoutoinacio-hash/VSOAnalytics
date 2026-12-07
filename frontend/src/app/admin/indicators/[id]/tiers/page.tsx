"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";

import { NivelGeralGauge } from "@/components/dashboard/NivelGeralGauge";
import { backendFetch } from "@/lib/api";
import type { TierConfig } from "@/lib/types";

type TierDraft = Omit<TierConfig, "id" | "indicator_id">;

const EMPTY_TIER: TierDraft = {
  tier_index: 0,
  label: "",
  color_hex: "#2E5FB3",
  icon_key: null,
  icon_circle_url: null,
  icon_bold_url: null,
  hit_min: 0,
  hit_max: 100,
  earn_rate: 0.5,
  active: true,
};

export default function TiersPage() {
  const { id } = useParams<{ id: string }>();
  const [tiers, setTiers] = useState<TierConfig[]>([]);
  const [draft, setDraft] = useState<TierDraft>(EMPTY_TIER);
  const [error, setError] = useState<string | null>(null);
  const [previewPct, setPreviewPct] = useState(60);

  async function load() {
    const data = await backendFetch<TierConfig[]>(`/indicators/${id}/tiers`);
    setTiers(data.sort((a, b) => a.tier_index - b.tier_index));
  }

  // `load` is redefined every render; only re-fetching on `id` change (not on every render) is
  // the intent here, so it's deliberately left out of the dependency array.
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  async function createTier() {
    setError(null);
    try {
      await backendFetch<TierConfig>(`/indicators/${id}/tiers`, { method: "POST", body: JSON.stringify(draft) });
      setDraft({ ...EMPTY_TIER, tier_index: tiers.length });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  async function deleteTier(tierId: number) {
    await backendFetch(`/indicators/${id}/tiers/${tierId}`, { method: "DELETE" });
    await load();
  }

  const inputClass = "border rounded-md px-2 py-1.5 bg-surface border-mist text-sm";

  return (
    <div className="max-w-3xl flex flex-col gap-8">
      <h1 className="font-display text-lg font-semibold">Faixas de desempenho (tiers)</h1>
      <p className="text-sm opacity-60 -mt-4">
        Defina quantas faixas quiser (não precisa ser 4). Faixas não podem se sobrepor em hit%.
      </p>

      <div className="rounded-xl border border-mist divide-y divide-mist">
        {tiers.length === 0 && <p className="p-4 text-sm opacity-60">Nenhuma faixa ainda.</p>}
        {tiers.map((t) => (
          <div key={t.id} className="flex items-center justify-between p-3">
            <div className="flex items-center gap-3">
              <span className="w-4 h-4 rounded-full" style={{ backgroundColor: t.color_hex }} />
              <span className="font-medium text-sm">{t.label}</span>
              <span className="text-xs opacity-60">
                {t.hit_min}% – {t.hit_max}% · ganha {(t.earn_rate * 100).toFixed(0)}% das moedas
              </span>
            </div>
            <button onClick={() => deleteTier(t.id)} className="text-xs text-red-600">
              Remover
            </button>
          </div>
        ))}
      </div>

      <div className="rounded-lg border border-mist p-4 flex flex-col gap-3">
        <h2 className="font-medium text-sm">Nova faixa</h2>
        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1 text-xs">
            Rótulo
            <input className={inputClass} value={draft.label} onChange={(e) => setDraft({ ...draft, label: e.target.value })} />
          </label>
          <label className="flex flex-col gap-1 text-xs">
            Cor
            <input
              type="color"
              className={inputClass}
              value={draft.color_hex}
              onChange={(e) => setDraft({ ...draft, color_hex: e.target.value })}
            />
          </label>
          <label className="flex flex-col gap-1 text-xs">
            Índice (0 = melhor)
            <input
              type="number"
              className={inputClass}
              value={draft.tier_index}
              onChange={(e) => setDraft({ ...draft, tier_index: Number(e.target.value) })}
            />
          </label>
          <div />
          <label className="flex flex-col gap-1 text-xs">
            Hit% mínimo
            <input
              type="number"
              className={inputClass}
              value={draft.hit_min}
              onChange={(e) => setDraft({ ...draft, hit_min: Number(e.target.value) })}
            />
          </label>
          <label className="flex flex-col gap-1 text-xs">
            Hit% máximo
            <input
              type="number"
              className={inputClass}
              value={draft.hit_max}
              onChange={(e) => setDraft({ ...draft, hit_max: Number(e.target.value) })}
            />
          </label>
          <label className="flex flex-col gap-1 text-xs col-span-2">
            Taxa de ganho de moedas ({(draft.earn_rate * 100).toFixed(0)}%)
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={draft.earn_rate}
              onChange={(e) => setDraft({ ...draft, earn_rate: Number(e.target.value) })}
            />
          </label>
        </div>
        {error && <p className="text-red-600 text-sm">{error}</p>}
        <button onClick={createTier} className="w-fit px-4 py-1.5 rounded-md bg-brand text-white text-sm">
          Adicionar faixa
        </button>
      </div>

      {tiers.length > 0 && (
        <div className="rounded-lg border border-mist p-4 flex flex-col items-center gap-3">
          <h2 className="font-medium text-sm self-start">Preview do gauge</h2>
          <NivelGeralGauge pct={previewPct / 100} tiers={tiers} initial="?" totalEarned={previewPct} totalMax={100} />
          <input
            type="range"
            min={0}
            max={100}
            value={previewPct}
            onChange={(e) => setPreviewPct(Number(e.target.value))}
            className="w-full max-w-xs"
          />
          <span className="text-xs opacity-60">{previewPct}% de aproveitamento simulado</span>
        </div>
      )}
    </div>
  );
}
