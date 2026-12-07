"use client";

import { useEffect, useState } from "react";

import { backendFetch } from "@/lib/api";
import type { AdminProductData } from "@/lib/types";

type ProductDraft = Omit<AdminProductData, "id">;

const EMPTY: ProductDraft = {
  name: "",
  description: "",
  image_url: "",
  price_coins: 10,
  product_type: "fisico",
  stock: null,
  featured: false,
  active: true,
};

const TYPE_LABELS: Record<string, string> = { fisico: "Físico", experiencia: "Experiência", rifa: "Rifa" };

export default function AdminMarketPage() {
  const [products, setProducts] = useState<AdminProductData[]>([]);
  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<ProductDraft>(EMPTY);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    setProducts(await backendFetch<AdminProductData[]>("/admin/products"));
  }

  useEffect(() => {
    load();
  }, []);

  function startCreate() {
    setDraft(EMPTY);
    setEditingId(null);
    setCreating(true);
    setError(null);
  }

  function startEdit(product: AdminProductData) {
    const { id, ...rest } = product;
    setDraft(rest);
    setEditingId(id);
    setCreating(true);
    setError(null);
  }

  async function save() {
    setError(null);
    try {
      const body = JSON.stringify({ ...draft, stock: draft.stock === null || Number.isNaN(draft.stock) ? null : draft.stock });
      if (editingId) {
        await backendFetch<AdminProductData>(`/admin/products/${editingId}`, { method: "PUT", body });
      } else {
        await backendFetch<AdminProductData>("/admin/products", { method: "POST", body });
      }
      setCreating(false);
      setEditingId(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  async function remove(id: string) {
    await backendFetch(`/admin/products/${id}`, { method: "DELETE" });
    await load();
  }

  const inputClass = "border rounded-md px-2 py-1.5 bg-surface border-mist text-sm";

  return (
    <div className="max-w-3xl flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <h1 className="font-display text-lg font-semibold">Loja de Recompensas — Produtos</h1>
        <button onClick={creating ? () => setCreating(false) : startCreate} className="text-sm px-3 py-1.5 rounded-md bg-brand text-white">
          {creating ? "Cancelar" : "Novo produto"}
        </button>
      </div>

      {creating && (
        <div className="rounded-lg border border-mist p-4 flex flex-col gap-3">
          <div className="flex gap-3">
            <input
              placeholder="Nome"
              className={`${inputClass} flex-1`}
              value={draft.name}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
            />
            <select
              className={inputClass}
              value={draft.product_type}
              onChange={(e) => setDraft({ ...draft, product_type: e.target.value })}
            >
              <option value="fisico">Físico</option>
              <option value="experiencia">Experiência</option>
              <option value="rifa">Rifa</option>
            </select>
          </div>

          <textarea
            placeholder="Descrição (opcional)"
            className={inputClass}
            rows={2}
            value={draft.description ?? ""}
            onChange={(e) => setDraft({ ...draft, description: e.target.value })}
          />

          <input
            placeholder="URL da imagem (opcional)"
            className={inputClass}
            value={draft.image_url ?? ""}
            onChange={(e) => setDraft({ ...draft, image_url: e.target.value })}
          />

          <div className="flex gap-3 items-center flex-wrap">
            <label className="text-sm flex items-center gap-2">
              Preço (moedas)
              <input
                type="number"
                className={`${inputClass} w-24`}
                value={draft.price_coins}
                onChange={(e) => setDraft({ ...draft, price_coins: Number(e.target.value) })}
              />
            </label>
            <label className="text-sm flex items-center gap-2">
              Estoque (vazio = ilimitado)
              <input
                type="number"
                className={`${inputClass} w-24`}
                value={draft.stock ?? ""}
                onChange={(e) => setDraft({ ...draft, stock: e.target.value === "" ? null : Number(e.target.value) })}
              />
            </label>
            <label className="text-sm flex items-center gap-2">
              <input
                type="checkbox"
                checked={draft.featured}
                onChange={(e) => setDraft({ ...draft, featured: e.target.checked })}
              />
              Em destaque
            </label>
            <label className="text-sm flex items-center gap-2">
              <input
                type="checkbox"
                checked={draft.active}
                onChange={(e) => setDraft({ ...draft, active: e.target.checked })}
              />
              Ativo (visível na vitrine)
            </label>
          </div>

          {error && <p className="text-red-600 text-sm">{error}</p>}
          <button onClick={save} className="w-fit px-4 py-1.5 rounded-md bg-brand text-white text-sm">
            {editingId ? "Salvar alterações" : "Criar"}
          </button>
        </div>
      )}

      <div className="rounded-xl border border-mist divide-y divide-mist">
        {products.length === 0 && <p className="p-4 text-sm opacity-60">Nenhum produto ainda.</p>}
        {products.map((p) => (
          <div key={p.id} className="flex items-center justify-between p-4">
            <div>
              <div className="font-medium flex items-center gap-2">
                {p.name}
                {p.featured && <span className="text-[10px] uppercase tracking-wide text-info bg-info/10 px-1.5 py-0.5 rounded">destaque</span>}
                {!p.active && <span className="text-[10px] uppercase tracking-wide text-red-600 bg-red-50 px-1.5 py-0.5 rounded">inativo</span>}
              </div>
              <div className="text-xs opacity-60">
                {TYPE_LABELS[p.product_type] ?? p.product_type} · {p.price_coins} moedas
                {p.stock !== null && ` · estoque ${p.stock}`}
              </div>
            </div>
            <div className="flex gap-3 text-sm">
              <button onClick={() => startEdit(p)} className="underline">
                Editar
              </button>
              <button onClick={() => remove(p.id)} className="text-red-600">
                Remover
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
