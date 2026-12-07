"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { SkeletonLines } from "@/components/Skeleton";
import { backendFetch } from "@/lib/api";
import type { KnowledgeArticleData } from "@/lib/types";

interface ReindexStatus {
  status: "idle" | "running" | "success" | "error";
  chunks_indexed?: number;
  error?: string;
}

const STATUS_LABEL: Record<string, string> = {
  idle: "",
  running: "Reindexando…",
  success: "Índice atualizado",
  error: "Falhou",
};

export default function KnowledgeBasePage() {
  const [articles, setArticles] = useState<KnowledgeArticleData[] | null>(null);
  const [reindexStatus, setReindexStatus] = useState<ReindexStatus | null>(null);
  const [reindexing, setReindexing] = useState(false);

  async function load() {
    setArticles(await backendFetch<KnowledgeArticleData[]>("/admin/knowledge"));
  }

  useEffect(() => {
    load();
  }, []);

  async function pollReindexStatus() {
    const status = await backendFetch<ReindexStatus>("/admin/knowledge/reindex/status");
    setReindexStatus(status);
    if (status.status === "running") {
      setTimeout(pollReindexStatus, 1500);
    } else {
      setReindexing(false);
    }
  }

  async function reindex() {
    setReindexing(true);
    await backendFetch("/admin/knowledge/reindex", { method: "POST" });
    pollReindexStatus();
  }

  if (!articles) return <SkeletonLines />;

  const publishedCount = articles.filter((a) => a.status === "published").length;

  return (
    <div className="max-w-4xl flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <h1 className="font-display text-lg font-semibold">Base de Conhecimento</h1>
        <div className="flex items-center gap-3">
          {reindexStatus && (
            <span className="text-xs opacity-60">
              {STATUS_LABEL[reindexStatus.status]}
              {reindexStatus.status === "success" && ` · ${reindexStatus.chunks_indexed} trechos`}
              {reindexStatus.status === "error" && `: ${reindexStatus.error}`}
            </span>
          )}
          <button
            onClick={reindex}
            disabled={reindexing || publishedCount === 0}
            title={publishedCount === 0 ? "Publique ao menos um artigo antes de reindexar" : undefined}
            className="text-sm px-3 py-1.5 rounded-md border border-mist disabled:opacity-40"
          >
            {reindexing ? "Reindexando…" : "Reindexar"}
          </button>
          <Link href="/admin/knowledge-base/new" className="text-sm px-3 py-1.5 rounded-md bg-brand text-white">
            Novo artigo
          </Link>
        </div>
      </div>

      <div className="rounded-xl border border-mist divide-y divide-mist">
        {articles.length === 0 && <p className="p-4 text-sm opacity-60">Nenhum artigo ainda.</p>}
        {articles.map((a) => (
          <Link
            key={a.id}
            href={`/admin/knowledge-base/${a.id}`}
            className="flex items-center justify-between p-4 hover:bg-brand-tint/30 transition-colors"
          >
            <div>
              <div className="font-medium text-sm">{a.titulo}</div>
              <div className="text-xs opacity-60">
                {a.canal} · {a.categoria}
                {a.subcategoria ? ` · ${a.subcategoria}` : ""}
              </div>
            </div>
            <span
              className={`text-[10px] uppercase tracking-wide px-2 py-0.5 rounded ${
                a.status === "published" ? "text-brand bg-brand-tint" : "text-muted bg-mist"
              }`}
            >
              {a.status === "published" ? "Publicado" : "Rascunho"}
            </span>
          </Link>
        ))}
      </div>
    </div>
  );
}
