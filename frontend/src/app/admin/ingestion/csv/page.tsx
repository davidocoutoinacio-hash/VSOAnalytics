"use client";

import { useEffect, useRef, useState } from "react";

import { backendFetch } from "@/lib/api";
import type { IngestionBatchConfig } from "@/lib/types";

export default function CsvIngestionPage() {
  const [batches, setBatches] = useState<IngestionBatchConfig[]>([]);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  async function load() {
    setBatches(await backendFetch<IngestionBatchConfig[]>("/admin/ingestion/csv/batches"));
  }

  useEffect(() => {
    load();
  }, []);

  async function downloadTemplate() {
    const res = await fetch("/api/proxy/admin/ingestion/csv/template");
    const text = await res.text();
    const blob = new Blob([text], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "vora_template.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleUpload() {
    const file = fileInputRef.current?.files?.[0];
    if (!file) return;
    setUploading(true);
    setMessage(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/proxy/admin/ingestion/csv", { method: "POST", body: formData });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail ?? "Erro ao importar");
      setMessage(`Importado: ${data.success_count} linha(s) ok, ${data.error_count} erro(s).`);
      if (fileInputRef.current) fileInputRef.current.value = "";
      await load();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="max-w-2xl flex flex-col gap-6">
      <h1 className="font-display text-lg font-semibold">Importação por CSV</h1>

      <div className="rounded-lg border border-mist p-4 flex flex-col gap-3">
        <p className="text-sm opacity-70">
          Colunas: <code>identification, indicator_name, date, original_result, original_goal, attribute_value</code>{" "}
          (a última é opcional). <code>identification</code> deve bater com o funcionário e{" "}
          <code>indicator_name</code> com um indicador já cadastrado.
        </p>
        <button onClick={downloadTemplate} className="w-fit text-sm underline">
          Baixar modelo (.csv)
        </button>
        <div className="flex items-center gap-3">
          <input ref={fileInputRef} type="file" accept=".csv" className="text-sm" />
          <button
            onClick={handleUpload}
            disabled={uploading}
            className="px-4 py-1.5 rounded-md bg-brand text-white text-sm disabled:opacity-50"
          >
            {uploading ? "Enviando…" : "Importar"}
          </button>
        </div>
        {message && <p className="text-sm">{message}</p>}
      </div>

      <div className="rounded-xl border border-mist divide-y divide-mist">
        {batches.length === 0 && <p className="p-4 text-sm opacity-60">Nenhuma importação ainda.</p>}
        {batches.map((b) => (
          <div key={b.id} className="p-3 flex flex-col gap-1">
            <div className="flex justify-between text-sm">
              <span className="font-medium">{b.filename ?? "arquivo"}</span>
              <span className="opacity-60 text-xs">{new Date(b.created_at).toLocaleString("pt-BR")}</span>
            </div>
            <div className="text-xs opacity-70">
              {b.success_count}/{b.row_count} linhas ok · {b.error_count} erro(s) · {b.status}
            </div>
            {b.error_log?.errors && b.error_log.errors.length > 0 && (
              <ul className="text-xs text-red-600 list-disc list-inside">
                {b.error_log.errors.slice(0, 5).map((e, i) => (
                  <li key={i}>
                    linha {e.line ?? e.row}: {e.error}
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
