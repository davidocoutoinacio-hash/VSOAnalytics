"use client";

import { useEffect, useState } from "react";

import { backendFetch } from "@/lib/api";
import type { Employee } from "@/lib/types";

const EMPTY = {
  email: "",
  password: "",
  name: "",
  identification: "",
  role: "employee",
  parent_immediate_user_id: "",
};

export default function EmployeesPage() {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [draft, setDraft] = useState(EMPTY);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    setEmployees(await backendFetch<Employee[]>("/employees"));
  }

  const managers = employees.filter((e) => e.role === "manager" || e.role === "tenant_admin");

  useEffect(() => {
    load();
  }, []);

  async function create() {
    setError(null);
    try {
      await backendFetch("/employees", { method: "POST", body: JSON.stringify(draft) });
      setDraft(EMPTY);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  async function deactivate(id: string) {
    await backendFetch(`/employees/${id}`, { method: "DELETE" });
    await load();
  }

  const inputClass = "border rounded-md px-2 py-1.5 bg-surface border-mist text-sm";

  return (
    <div className="max-w-2xl flex flex-col gap-6">
      <h1 className="font-display text-lg font-semibold">Funcionários</h1>

      <div className="rounded-xl border border-mist divide-y divide-mist">
        {employees.length === 0 && <p className="p-4 text-sm opacity-60">Nenhum funcionário ainda.</p>}
        {employees.map((e) => (
          <div key={e.id} className="flex items-center justify-between p-3">
            <div>
              <div className="text-sm font-medium">{e.name} {!e.active && <span className="opacity-50 text-xs">(inativo)</span>}</div>
              <div className="text-xs opacity-60">{e.email} · {e.role}</div>
            </div>
            {e.active && (
              <button onClick={() => deactivate(e.id)} className="text-xs text-red-600">
                Desativar
              </button>
            )}
          </div>
        ))}
      </div>

      <div className="rounded-lg border border-mist p-4 flex flex-col gap-3">
        <h2 className="font-medium text-sm">Novo funcionário</h2>
        <div className="grid grid-cols-2 gap-3">
          <input placeholder="Nome" className={inputClass} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
          <input placeholder="E-mail" className={inputClass} value={draft.email} onChange={(e) => setDraft({ ...draft, email: e.target.value })} />
          <input
            placeholder="Senha inicial"
            type="password"
            className={inputClass}
            value={draft.password}
            onChange={(e) => setDraft({ ...draft, password: e.target.value })}
          />
          <input
            placeholder="Matrícula (opcional)"
            className={inputClass}
            value={draft.identification}
            onChange={(e) => setDraft({ ...draft, identification: e.target.value })}
          />
          <select className={inputClass} value={draft.role} onChange={(e) => setDraft({ ...draft, role: e.target.value })}>
            <option value="employee">Funcionário</option>
            <option value="manager">Gestor</option>
            <option value="tenant_admin">Administrador</option>
          </select>
          <select
            className={inputClass}
            value={draft.parent_immediate_user_id}
            onChange={(e) => setDraft({ ...draft, parent_immediate_user_id: e.target.value })}
          >
            <option value="">Gestor imediato (opcional)</option>
            {managers.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </div>
        {error && <p className="text-red-600 text-sm">{error}</p>}
        <button onClick={create} className="w-fit px-4 py-1.5 rounded-md bg-brand text-white text-sm">
          Criar
        </button>
      </div>
    </div>
  );
}
