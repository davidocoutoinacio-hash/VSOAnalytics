"use client";

import { useEffect, useState } from "react";

import { backendFetch } from "@/lib/api";
import type { HierarchyLevel } from "@/lib/types";

export default function HierarchyPage() {
  const [levels, setLevels] = useState<HierarchyLevel[]>([]);
  const [name, setName] = useState("");
  const [weight, setWeight] = useState(1);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    setLevels(await backendFetch<HierarchyLevel[]>("/hierarchy-levels"));
  }

  useEffect(() => {
    load();
  }, []);

  async function create() {
    setError(null);
    try {
      await backendFetch("/hierarchy-levels", { method: "POST", body: JSON.stringify({ name, weight }) });
      setName("");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  async function remove(id: number) {
    await backendFetch(`/hierarchy-levels/${id}`, { method: "DELETE" });
    await load();
  }

  const inputClass = "border rounded-md px-2 py-1.5 bg-surface border-mist text-sm";

  return (
    <div className="max-w-lg flex flex-col gap-6">
      <h1 className="font-display text-lg font-semibold">Níveis hierárquicos</h1>

      <div className="rounded-xl border border-mist divide-y divide-mist">
        {levels.length === 0 && <p className="p-4 text-sm opacity-60">Nenhum nível ainda.</p>}
        {levels
          .sort((a, b) => a.weight - b.weight)
          .map((l) => (
            <div key={l.id} className="flex items-center justify-between p-3">
              <span className="text-sm">
                {l.name} <span className="opacity-60 text-xs">peso {l.weight}</span>
              </span>
              <button onClick={() => remove(l.id)} className="text-xs text-red-600">
                Remover
              </button>
            </div>
          ))}
      </div>

      <div className="flex gap-3 items-end">
        <label className="flex flex-col gap-1 text-xs flex-1">
          Nome
          <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="flex flex-col gap-1 text-xs w-24">
          Peso
          <input type="number" className={inputClass} value={weight} onChange={(e) => setWeight(Number(e.target.value))} />
        </label>
        <button onClick={create} className="px-4 py-1.5 rounded-md bg-brand text-white text-sm">
          Adicionar
        </button>
      </div>
      {error && <p className="text-red-600 text-sm">{error}</p>}
    </div>
  );
}
