"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { ChevronLeftIcon } from "@/components/icons";
import { backendFetch } from "@/lib/api";
import type { IndicatorConfig, TipData } from "@/lib/types";

export default function TipsPage() {
  const [search, setSearch] = useState("");
  const [indicators, setIndicators] = useState<IndicatorConfig[]>([]);
  const [tips, setTips] = useState<TipData[]>([]);
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState({ title: "", content: "", indicator_id: "" });

  async function load() {
    setTips(await backendFetch<TipData[]>(`/tips${search ? `?search=${encodeURIComponent(search)}` : ""}`));
  }

  useEffect(() => {
    backendFetch<IndicatorConfig[]>("/indicators").then(setIndicators);
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  async function create() {
    await backendFetch("/tips", {
      method: "POST",
      body: JSON.stringify({
        title: draft.title,
        content: draft.content,
        indicator_id: draft.indicator_id ? Number(draft.indicator_id) : null,
      }),
    });
    setDraft({ title: "", content: "", indicator_id: "" });
    setCreating(false);
    await load();
  }

  const inputClass = "border border-mist rounded-lg px-3.5 py-2.5 bg-surface text-sm w-full";

  return (
    <div className="max-w-2xl">
      <div className="flex items-center gap-3 mb-8">
        <Link href="/dashboard" className="text-muted hover:text-ink transition-colors">
          <ChevronLeftIcon />
        </Link>
        <h1 className="font-display text-3xl font-semibold text-ink">Dicas</h1>
      </div>

      {!creating ? (
        <>
          <p className="text-brand font-medium mb-4">De qual indicador você quer uma dica?</p>
          <input
            placeholder="Pesquise por um indicador ou palavra-chave"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full border border-mist rounded-full px-4 py-3 text-sm bg-surface mb-6"
          />
          <div className="flex gap-3 mb-8">
            <button
              onClick={() => setCreating(true)}
              className="px-5 py-2 rounded-full bg-rail text-rail-ink text-sm font-medium"
            >
              + Criar dica
            </button>
          </div>

          <div className="flex flex-col gap-3">
            {tips.length === 0 && <p className="text-sm text-muted">Nenhuma dica ainda.</p>}
            {tips.map((t) => (
              <div key={t.id} className="rounded-2xl border border-mist bg-surface p-4">
                <div className="flex items-center justify-between">
                  <p className="font-medium text-sm">{t.title}</p>
                  {t.indicator_name && (
                    <span className="text-[10px] uppercase tracking-wide text-info bg-info/10 px-2 py-0.5 rounded">
                      {t.indicator_name}
                    </span>
                  )}
                </div>
                <p className="text-sm text-ink/80 mt-1">{t.content}</p>
                <p className="text-xs text-muted mt-2">por {t.created_by_name}</p>
              </div>
            ))}
          </div>
        </>
      ) : (
        <div className="rounded-2xl border border-mist bg-surface p-6 flex flex-col gap-4">
          <h2 className="font-medium">Nova dica</h2>
          <input
            placeholder="Título"
            className={inputClass}
            value={draft.title}
            onChange={(e) => setDraft({ ...draft, title: e.target.value })}
          />
          <select
            className={inputClass}
            value={draft.indicator_id}
            onChange={(e) => setDraft({ ...draft, indicator_id: e.target.value })}
          >
            <option value="">Indicador (opcional)</option>
            {indicators.map((i) => (
              <option key={i.id} value={i.id}>
                {i.name}
              </option>
            ))}
          </select>
          <textarea
            placeholder="Conteúdo da dica"
            rows={4}
            className={inputClass}
            value={draft.content}
            onChange={(e) => setDraft({ ...draft, content: e.target.value })}
          />
          <div className="flex gap-3">
            <button onClick={create} className="px-5 py-2 rounded-full bg-rail text-rail-ink text-sm font-medium">
              Publicar
            </button>
            <button onClick={() => setCreating(false)} className="px-5 py-2 rounded-full border border-mist text-sm">
              Cancelar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
