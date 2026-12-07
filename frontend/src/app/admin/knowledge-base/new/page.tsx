"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { EMPTY_ARTICLE, KnowledgeArticleForm } from "@/components/admin/KnowledgeArticleForm";
import { backendFetch } from "@/lib/api";
import type { KnowledgeArticleData } from "@/lib/types";

export default function NewKnowledgeArticlePage() {
  const router = useRouter();
  const [draft, setDraft] = useState(EMPTY_ARTICLE);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function create() {
    setSaving(true);
    setError(null);
    try {
      const created = await backendFetch<KnowledgeArticleData>("/admin/knowledge", {
        method: "POST",
        body: JSON.stringify(draft),
      });
      router.push(`/admin/knowledge-base/${created.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="max-w-2xl flex flex-col gap-6">
      <h1 className="font-display text-lg font-semibold">Novo artigo</h1>

      <KnowledgeArticleForm draft={draft} onChange={setDraft} />

      {error && <p className="text-red-600 text-sm">{error}</p>}

      <div className="flex gap-3">
        <button
          onClick={create}
          disabled={saving || !draft.canal || !draft.categoria || !draft.titulo}
          className="px-5 py-2 rounded-md bg-brand text-white text-sm font-medium disabled:opacity-40"
        >
          {saving ? "Criando…" : "Criar"}
        </button>
      </div>
    </div>
  );
}
