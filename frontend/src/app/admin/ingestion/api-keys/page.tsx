"use client";

import { useEffect, useState } from "react";

import { backendFetch } from "@/lib/api";
import type { ApiKeyConfig } from "@/lib/types";

export default function ApiKeysPage() {
  const [keys, setKeys] = useState<ApiKeyConfig[]>([]);
  const [name, setName] = useState("");
  const [justCreatedKey, setJustCreatedKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    setKeys(await backendFetch<ApiKeyConfig[]>("/admin/ingestion/api-keys"));
  }

  useEffect(() => {
    load();
  }, []);

  async function create() {
    setError(null);
    try {
      const created = await backendFetch<ApiKeyConfig & { raw_key: string }>("/admin/ingestion/api-keys", {
        method: "POST",
        body: JSON.stringify({ name }),
      });
      setJustCreatedKey(created.raw_key);
      setName("");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  async function revoke(id: string) {
    await backendFetch(`/admin/ingestion/api-keys/${id}`, { method: "DELETE" });
    await load();
  }

  const inputClass = "border rounded-md px-2 py-1.5 bg-surface border-mist text-sm";

  return (
    <div className="max-w-2xl flex flex-col gap-6">
      <h1 className="font-display text-lg font-semibold">API de Ingestão</h1>
      <p className="text-sm opacity-70 -mt-4">
        Use uma chave para enviar dados diretamente do seu sistema:{" "}
        <code>POST /public/v1/results</code> com o cabeçalho <code>X-Api-Key</code>.
      </p>

      {justCreatedKey && (
        <div className="rounded-lg border-2 border-brand/30 bg-brand-tint p-4 flex flex-col gap-2">
          <p className="text-sm font-medium">
            Copie sua chave agora — ela não será exibida novamente:
          </p>
          <code className="text-xs break-all bg-mist p-2 rounded font-data">{justCreatedKey}</code>
          <button onClick={() => setJustCreatedKey(null)} className="w-fit text-xs underline">
            Ok, já copiei
          </button>
        </div>
      )}

      <div className="rounded-xl border border-mist divide-y divide-mist">
        {keys.length === 0 && <p className="p-4 text-sm opacity-60">Nenhuma chave ainda.</p>}
        {keys.map((k) => (
          <div key={k.id} className="flex items-center justify-between p-3">
            <div>
              <div className="text-sm font-medium">
                {k.name} {!k.active && <span className="opacity-50 text-xs">(revogada)</span>}
              </div>
              <div className="text-xs opacity-60">
                {k.key_prefix}… · último uso: {k.last_used_at ? new Date(k.last_used_at).toLocaleString("pt-BR") : "nunca"}
              </div>
            </div>
            {k.active && (
              <button onClick={() => revoke(k.id)} className="text-xs text-red-600">
                Revogar
              </button>
            )}
          </div>
        ))}
      </div>

      <div className="flex gap-2 items-end">
        <label className="flex flex-col gap-1 text-xs flex-1">
          Nome da chave (ex: Integração ERP)
          <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <button onClick={create} className="px-4 py-1.5 rounded-md bg-brand text-white text-sm">
          Criar chave
        </button>
      </div>
      {error && <p className="text-red-600 text-sm">{error}</p>}
    </div>
  );
}
