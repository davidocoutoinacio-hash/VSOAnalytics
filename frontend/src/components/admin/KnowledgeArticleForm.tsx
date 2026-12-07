"use client";

import type { KnowledgeArticleData } from "@/lib/types";

export type KnowledgeArticleDraft = Omit<KnowledgeArticleData, "id" | "created_at" | "updated_at">;

export const EMPTY_ARTICLE: KnowledgeArticleDraft = {
  canal: "",
  categoria: "",
  subcategoria: null,
  titulo: "",
  resumo: null,
  orientacao_cliente: null,
  orientacoes_internas: null,
  macro_principal: null,
  macros: [],
  registro_atendimento: null,
  titulo_atendimento: null,
  observacao_adicional: null,
  palavras_chave: [],
  condicoes_necessarias: [],
  perguntas_de_triagem: [],
  status: "draft",
};

function joinList(values: string[]): string {
  return values.join(", ");
}

function splitList(text: string): string[] {
  return text
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);
}

export function KnowledgeArticleForm({
  draft,
  onChange,
}: {
  draft: KnowledgeArticleDraft;
  onChange: (draft: KnowledgeArticleDraft) => void;
}) {
  const inputClass = "border rounded-md px-3 py-2 bg-surface border-mist w-full text-sm";

  function set<K extends keyof KnowledgeArticleDraft>(key: K, value: KnowledgeArticleDraft[K]) {
    onChange({ ...draft, [key]: value });
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex gap-3">
        <label className="flex flex-col gap-1 text-sm flex-1">
          Canal
          <input className={inputClass} value={draft.canal} onChange={(e) => set("canal", e.target.value)} />
        </label>
        <label className="flex flex-col gap-1 text-sm flex-1">
          Categoria
          <input className={inputClass} value={draft.categoria} onChange={(e) => set("categoria", e.target.value)} />
        </label>
        <label className="flex flex-col gap-1 text-sm flex-1">
          Subcategoria
          <input
            className={inputClass}
            value={draft.subcategoria ?? ""}
            onChange={(e) => set("subcategoria", e.target.value || null)}
          />
        </label>
      </div>

      <label className="flex flex-col gap-1 text-sm">
        Título
        <input className={inputClass} value={draft.titulo} onChange={(e) => set("titulo", e.target.value)} />
      </label>

      <label className="flex flex-col gap-1 text-sm">
        Resumo
        <textarea
          rows={2}
          className={inputClass}
          value={draft.resumo ?? ""}
          onChange={(e) => set("resumo", e.target.value || null)}
        />
      </label>

      <label className="flex flex-col gap-1 text-sm">
        Orientações ao cliente
        <textarea
          rows={3}
          className={inputClass}
          value={draft.orientacao_cliente ?? ""}
          onChange={(e) => set("orientacao_cliente", e.target.value || null)}
        />
      </label>

      <label className="flex flex-col gap-1 text-sm">
        Orientações internas
        <textarea
          rows={4}
          placeholder="Conteúdo principal usado pelo assistente para responder"
          className={inputClass}
          value={draft.orientacoes_internas ?? ""}
          onChange={(e) => set("orientacoes_internas", e.target.value || null)}
        />
      </label>

      <div className="flex gap-3">
        <label className="flex flex-col gap-1 text-sm flex-1">
          Macro principal
          <input
            className={inputClass}
            value={draft.macro_principal ?? ""}
            onChange={(e) => set("macro_principal", e.target.value || null)}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm flex-1">
          Macros (separadas por vírgula)
          <input
            className={inputClass}
            value={joinList(draft.macros)}
            onChange={(e) => set("macros", splitList(e.target.value))}
          />
        </label>
      </div>

      <div className="flex gap-3">
        <label className="flex flex-col gap-1 text-sm flex-1">
          Registro do atendimento
          <input
            className={inputClass}
            value={draft.registro_atendimento ?? ""}
            onChange={(e) => set("registro_atendimento", e.target.value || null)}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm flex-1">
          Título do atendimento
          <input
            className={inputClass}
            value={draft.titulo_atendimento ?? ""}
            onChange={(e) => set("titulo_atendimento", e.target.value || null)}
          />
        </label>
      </div>

      <label className="flex flex-col gap-1 text-sm">
        Observação adicional
        <textarea
          rows={2}
          className={inputClass}
          value={draft.observacao_adicional ?? ""}
          onChange={(e) => set("observacao_adicional", e.target.value || null)}
        />
      </label>

      <label className="flex flex-col gap-1 text-sm">
        Palavras-chave (separadas por vírgula)
        <input
          className={inputClass}
          value={joinList(draft.palavras_chave)}
          onChange={(e) => set("palavras_chave", splitList(e.target.value))}
        />
      </label>

      <label className="flex flex-col gap-1 text-sm">
        Condições necessárias (separadas por vírgula)
        <input
          className={inputClass}
          value={joinList(draft.condicoes_necessarias)}
          onChange={(e) => set("condicoes_necessarias", splitList(e.target.value))}
        />
      </label>

      <label className="flex flex-col gap-1 text-sm">
        Perguntas de triagem (separadas por vírgula)
        <input
          className={inputClass}
          value={joinList(draft.perguntas_de_triagem)}
          onChange={(e) => set("perguntas_de_triagem", splitList(e.target.value))}
        />
      </label>

      <label className="flex flex-col gap-1 text-sm w-48">
        Status
        <select className={inputClass} value={draft.status} onChange={(e) => set("status", e.target.value as "draft" | "published")}>
          <option value="draft">Rascunho</option>
          <option value="published">Publicado</option>
        </select>
      </label>
    </div>
  );
}
