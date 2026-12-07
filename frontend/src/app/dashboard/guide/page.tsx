"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { ChevronLeftIcon } from "@/components/icons";
import { backendFetch } from "@/lib/api";
import type { GuideItemData } from "@/lib/types";

export default function GuidePage() {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [sort, setSort] = useState("recent");
  const [categories, setCategories] = useState<string[]>([]);
  const [items, setItems] = useState<GuideItemData[]>([]);

  useEffect(() => {
    backendFetch<string[]>("/guide/categories").then(setCategories);
  }, []);

  useEffect(() => {
    const params = new URLSearchParams({ sort });
    if (category) params.set("category", category);
    if (search) params.set("search", search);
    backendFetch<GuideItemData[]>(`/guide?${params.toString()}`).then(setItems);
  }, [search, category, sort]);

  return (
    <div>
      <div className="flex items-center gap-3 mb-8">
        <Link href="/dashboard" className="text-muted hover:text-ink transition-colors">
          <ChevronLeftIcon />
        </Link>
        <h1 className="font-display text-3xl font-semibold text-ink">Guia</h1>
      </div>

      <div className="flex gap-3 mb-8">
        <input
          placeholder="Pesquisar"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="flex-1 border border-mist rounded-full px-4 py-2.5 text-sm bg-surface"
        />
      </div>

      <div className="grid grid-cols-[220px_1fr] gap-10">
        <div className="flex flex-col gap-6">
          <div>
            <p className="text-sm font-medium mb-3">Categorias</p>
            <div className="flex flex-col gap-2 text-sm">
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="radio" checked={category === ""} onChange={() => setCategory("")} /> Todos
              </label>
              {categories.map((c) => (
                <label key={c} className="flex items-center gap-2 cursor-pointer">
                  <input type="radio" checked={category === c} onChange={() => setCategory(c)} /> {c}
                </label>
              ))}
            </div>
          </div>
          <div>
            <p className="text-sm font-medium mb-3">Ordenar por</p>
            <div className="flex flex-col gap-2 text-sm">
              {[
                { value: "recent", label: "Mais recente" },
                { value: "oldest", label: "Mais antigo" },
                { value: "az", label: "Nome A a Z" },
                { value: "za", label: "Nome Z a A" },
              ].map((opt) => (
                <label key={opt.value} className="flex items-center gap-2 cursor-pointer">
                  <input type="radio" checked={sort === opt.value} onChange={() => setSort(opt.value)} /> {opt.label}
                </label>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-3">
          {items.length === 0 && (
            <p className="text-sm text-muted">Ainda não há conteúdos no Guia. Se houver dúvidas, verifique com sua liderança.</p>
          )}
          {items.map((item) => (
            <div key={item.id} className="rounded-2xl border border-mist bg-surface p-5">
              <div className="flex items-center justify-between mb-2">
                <p className="font-medium">{item.title}</p>
                <span className="text-[10px] uppercase tracking-wide text-info bg-info/10 px-2 py-0.5 rounded">
                  {item.category}
                </span>
              </div>
              <p className="text-sm text-ink/80 whitespace-pre-wrap">{item.content}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
