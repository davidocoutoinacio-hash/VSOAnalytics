"use client";

import { useEffect, useState } from "react";

import { backendFetch } from "@/lib/api";
import type { Employee, IndicatorConfig } from "@/lib/types";

export default function ManualIngestionPage() {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [indicators, setIndicators] = useState<IndicatorConfig[]>([]);
  const [form, setForm] = useState({
    user_id: "",
    indicator_id: "",
    date: new Date().toISOString().slice(0, 10),
    original_result: 0,
    original_goal: 100,
  });
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    backendFetch<Employee[]>("/employees").then(setEmployees);
    backendFetch<IndicatorConfig[]>("/indicators").then(setIndicators);
  }, []);

  async function submit() {
    setMessage(null);
    try {
      await backendFetch("/admin/results/manual", {
        method: "POST",
        body: JSON.stringify({ ...form, indicator_id: Number(form.indicator_id) }),
      });
      setMessage("Lançamento salvo.");
    } catch (err) {
      setMessage(err instanceof Error ? err.message : String(err));
    }
  }

  const inputClass = "border rounded-md px-2 py-1.5 bg-surface border-mist text-sm w-full";

  return (
    <div className="max-w-md flex flex-col gap-4">
      <h1 className="font-display text-lg font-semibold">Lançamento manual</h1>

      <label className="flex flex-col gap-1 text-xs">
        Funcionário
        <select className={inputClass} value={form.user_id} onChange={(e) => setForm({ ...form, user_id: e.target.value })}>
          <option value="">Selecione…</option>
          {employees.map((e) => (
            <option key={e.id} value={e.id}>
              {e.name}
            </option>
          ))}
        </select>
      </label>

      <label className="flex flex-col gap-1 text-xs">
        Indicador
        <select
          className={inputClass}
          value={form.indicator_id}
          onChange={(e) => setForm({ ...form, indicator_id: e.target.value })}
        >
          <option value="">Selecione…</option>
          {indicators.map((i) => (
            <option key={i.id} value={i.id}>
              {i.name}
            </option>
          ))}
        </select>
      </label>

      <label className="flex flex-col gap-1 text-xs">
        Data
        <input type="date" className={inputClass} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
      </label>

      <div className="flex gap-3">
        <label className="flex flex-col gap-1 text-xs flex-1">
          Resultado bruto
          <input
            type="number"
            className={inputClass}
            value={form.original_result}
            onChange={(e) => setForm({ ...form, original_result: Number(e.target.value) })}
          />
        </label>
        <label className="flex flex-col gap-1 text-xs flex-1">
          Meta bruta
          <input
            type="number"
            className={inputClass}
            value={form.original_goal}
            onChange={(e) => setForm({ ...form, original_goal: Number(e.target.value) })}
          />
        </label>
      </div>

      {message && <p className="text-sm">{message}</p>}
      <button
        onClick={submit}
        disabled={!form.user_id || !form.indicator_id}
        className="w-fit px-6 py-2 rounded-md bg-brand text-white disabled:opacity-50"
      >
        Salvar
      </button>
    </div>
  );
}
