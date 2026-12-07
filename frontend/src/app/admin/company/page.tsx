"use client";

import { useEffect, useState } from "react";

import { SkeletonLines } from "@/components/Skeleton";
import { backendFetch } from "@/lib/api";
import type { TenantConfig } from "@/lib/types";

export default function CompanyPage() {
  const [tenant, setTenant] = useState<TenantConfig | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    backendFetch<TenantConfig>("/tenants/me").then(setTenant);
  }, []);

  async function save() {
    if (!tenant) return;
    setSaving(true);
    setMessage(null);
    try {
      const updated = await backendFetch<TenantConfig>("/tenants/me", {
        method: "PUT",
        body: JSON.stringify({
          name: tenant.name,
          closing_day: tenant.closing_day,
          timezone: tenant.timezone,
          primary_color: tenant.primary_color,
          accent_color: tenant.accent_color,
          logo_url: tenant.logo_url,
          assistant_name: tenant.assistant_name,
          persona_blurb: tenant.persona_blurb,
        }),
      });
      setTenant(updated);
      setMessage("Salvo com sucesso.");
    } catch (err) {
      setMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  }

  if (!tenant) return <SkeletonLines />;

  const inputClass = "border rounded-md px-3 py-2 bg-surface border-mist w-full";

  return (
    <div className="max-w-lg flex flex-col gap-6">
      <h1 className="font-display text-lg font-semibold">Empresa</h1>

      <label className="flex flex-col gap-1 text-sm">
        Nome
        <input className={inputClass} value={tenant.name} onChange={(e) => setTenant({ ...tenant, name: e.target.value })} />
      </label>

      <label className="flex flex-col gap-1 text-sm">
        Dia de fechamento do ciclo (1-28)
        <input
          type="number"
          min={1}
          max={28}
          className={inputClass}
          value={tenant.closing_day}
          onChange={(e) => setTenant({ ...tenant, closing_day: Number(e.target.value) })}
        />
      </label>

      <label className="flex flex-col gap-1 text-sm">
        Fuso horário
        <input
          className={inputClass}
          value={tenant.timezone}
          onChange={(e) => setTenant({ ...tenant, timezone: e.target.value })}
        />
      </label>

      <div className="flex gap-4">
        <label className="flex flex-col gap-1 text-sm flex-1">
          Cor primária
          <div className="flex items-center gap-2">
            <input
              type="color"
              value={tenant.primary_color}
              onChange={(e) => setTenant({ ...tenant, primary_color: e.target.value })}
            />
            <input
              className={inputClass}
              value={tenant.primary_color}
              onChange={(e) => setTenant({ ...tenant, primary_color: e.target.value })}
            />
          </div>
        </label>
        <label className="flex flex-col gap-1 text-sm flex-1">
          Cor de destaque
          <div className="flex items-center gap-2">
            <input
              type="color"
              value={tenant.accent_color}
              onChange={(e) => setTenant({ ...tenant, accent_color: e.target.value })}
            />
            <input
              className={inputClass}
              value={tenant.accent_color}
              onChange={(e) => setTenant({ ...tenant, accent_color: e.target.value })}
            />
          </div>
        </label>
      </div>

      <div className="rounded-lg border border-mist p-4 flex items-center gap-3">
        <span
          className="px-4 py-2 rounded-md text-white text-sm font-medium"
          style={{ backgroundColor: tenant.primary_color }}
        >
          Botão primário
        </span>
        <span
          className="px-4 py-2 rounded-md text-white text-sm font-medium"
          style={{ backgroundColor: tenant.accent_color }}
        >
          Destaque
        </span>
        <span className="text-xs opacity-60">preview ao vivo</span>
      </div>

      <div className="border-t border-mist pt-6 flex flex-col gap-6">
        <h2 className="font-display text-base font-semibold">Assistente de IA</h2>

        <label className="flex flex-col gap-1 text-sm">
          Nome do assistente
          <input
            className={inputClass}
            value={tenant.assistant_name}
            onChange={(e) => setTenant({ ...tenant, assistant_name: e.target.value })}
          />
        </label>

        <label className="flex flex-col gap-1 text-sm">
          Personalidade (opcional)
          <textarea
            rows={3}
            placeholder="Ex: tom informal e direto, sempre chama o atendente de você…"
            className={inputClass}
            value={tenant.persona_blurb ?? ""}
            onChange={(e) => setTenant({ ...tenant, persona_blurb: e.target.value || null })}
          />
          <span className="text-xs text-muted">Só ajusta o tom das respostas — nunca sobrepõe as regras do assistente.</span>
        </label>
      </div>

      {message && <p className="text-sm">{message}</p>}

      <button
        onClick={save}
        disabled={saving}
        className="bg-brand text-white rounded-md py-2 font-medium disabled:opacity-50 w-fit px-6"
      >
        {saving ? "Salvando…" : "Salvar"}
      </button>
    </div>
  );
}
