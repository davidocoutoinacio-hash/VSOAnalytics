"use client";

import { useEffect, useState } from "react";

import { backendFetch } from "@/lib/api";
import type { AuditEntry } from "@/lib/types";

export default function AuditPage() {
  const [entries, setEntries] = useState<AuditEntry[]>([]);

  useEffect(() => {
    backendFetch<AuditEntry[]>("/admin/audit").then(setEntries);
  }, []);

  return (
    <div className="max-w-2xl flex flex-col gap-4">
      <h1 className="font-display text-lg font-semibold">Log de auditoria</h1>
      <div className="rounded-xl border border-mist divide-y divide-mist">
        {entries.length === 0 && <p className="p-4 text-sm opacity-60">Nenhum evento registrado ainda.</p>}
        {entries.map((e) => (
          <div key={e.id} className="p-3 text-sm flex flex-col gap-0.5">
            <div className="flex justify-between">
              <span className="font-medium">{e.action}</span>
              <span className="opacity-60 text-xs">{new Date(e.created_at).toLocaleString("pt-BR")}</span>
            </div>
            {e.metadata && <pre className="text-xs opacity-60 whitespace-pre-wrap">{JSON.stringify(e.metadata)}</pre>}
          </div>
        ))}
      </div>
    </div>
  );
}
