"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { KnowledgeArticleForm, type KnowledgeArticleDraft } from "@/components/admin/KnowledgeArticleForm";
import { SkeletonLines } from "@/components/Skeleton";
import { backendFetch } from "@/lib/api";
import type { KnowledgeArticleData } from "@/lib/types";

export default function EditKnowledgeArticlePage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [draft, setDraft] = useState<KnowledgeArticleDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    backendFetch<KnowledgeArticleData>(`/admin/knowledge/${id}`).then((data) => setDraft(data));
  }, [id]);

  async function save() {
    if (!draft) return;
    setSaving(true);
    setMessage(null);
    try {
      await backendFetch<KnowledgeArticleData>(`/admin/knowledge/${id}`, {
        method: "PATCH",
        body: JSON.stringify(draft),
      });
      setMessage("Salvo com sucesso.");
    } catch (err) {
      setMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    setDeleting(true);
    try {
      await backendFetch(`/admin/knowledge/${id}`, { method: "DELETE" });
      router.push("/admin/knowledge-base");
    } finally {
      setDeleting(false);
    }
  }

  if (!draft) return <SkeletonLines />;

  return (
    <div className="max-w-2xl flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <h1 className="font-display text-lg font-semibold">{draft.titulo || "Editar artigo"}</h1>
        <button
          onClick={remove}
          disabled={deleting}
          className="text-sm px-3 py-1.5 rounded-md border border-mist text-red-600 disabled:opacity-40"
        >
          {deleting ? "Excluindo…" : "Excluir"}
        </button>
      </div>

      <KnowledgeArticleForm draft={draft} onChange={setDraft} />

      {message && <p className="text-sm">{message}</p>}

      <div className="flex gap-3">
        <button
          onClick={save}
          disabled={saving}
          className="px-5 py-2 rounded-md bg-brand text-white text-sm font-medium disabled:opacity-40"
        >
          {saving ? "Salvando…" : "Salvar"}
        </button>
      </div>
    </div>
  );
}
