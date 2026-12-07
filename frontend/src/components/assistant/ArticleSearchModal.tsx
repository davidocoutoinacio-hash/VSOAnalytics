"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { BookOpen, ChevronDown, ChevronUp, FileText, Filter, Loader2, Search, Send, Tag, X, XCircle } from "lucide-react";

import { backendFetch } from "@/lib/api";
import { cn } from "@/lib/cn";
import type { ArticleFacetValue, ArticleSearchResponseData, ArticleSearchResultData } from "@/lib/types";
import { OttoAvatar } from "./OttoAvatar";

function toggleValue(values: string[], value: string) {
  return values.includes(value) ? values.filter((item) => item !== value) : [...values, value];
}

export function ArticleSearchModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<ArticleSearchResultData[]>([]);
  const [facets, setFacets] = useState<ArticleSearchResponseData["facets"]>({
    canais: [],
    categorias: [],
    subcategorias: [],
  });
  const [selectedCanais, setSelectedCanais] = useState<string[]>([]);
  const [selectedCategorias, setSelectedCategorias] = useState<string[]>([]);
  const [filtersExpanded, setFiltersExpanded] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [totalIndexed, setTotalIndexed] = useState(0);
  const [totalFiltered, setTotalFiltered] = useState(0);
  const [isSearching, setIsSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [articleAskOpen, setArticleAskOpen] = useState(false);
  const [articleQuestion, setArticleQuestion] = useState("");
  const [articleAnswer, setArticleAnswer] = useState("");
  const [articleAskError, setArticleAskError] = useState<string | null>(null);
  const [isAskingArticle, setIsAskingArticle] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const selectedArticle = useMemo(
    () => results.find((article) => article.id === selectedId) ?? results[0] ?? null,
    [results, selectedId]
  );
  const selectedContent = useMemo(() => selectedArticle?.content.replace(/^#\s+.+\n+/, "") ?? "", [selectedArticle]);
  const activeFilterCount = selectedCanais.length + selectedCategorias.length;

  const askAboutArticle = useCallback(async () => {
    const question = articleQuestion.trim();
    if (!selectedArticle || question.length < 3 || isAskingArticle) return;

    setIsAskingArticle(true);
    setArticleAskError(null);
    setArticleAnswer("");
    try {
      const data = await backendFetch<{ answer: string }>(`/assistant/articles/${selectedArticle.id}/ask`, {
        method: "POST",
        body: JSON.stringify({ question }),
      });
      setArticleAnswer(data.answer ?? "");
    } catch (err) {
      setArticleAskError(err instanceof Error ? err.message : "Erro ao consultar o assistente.");
    } finally {
      setIsAskingArticle(false);
    }
  }, [articleQuestion, isAskingArticle, selectedArticle]);

  const searchArticles = useCallback(
    async (value: string) => {
      setIsSearching(true);
      setError(null);
      try {
        const params = new URLSearchParams();
        if (value.trim()) params.set("q", value.trim());
        selectedCanais.forEach((canal) => params.append("canal", canal));
        selectedCategorias.forEach((categoria) => params.append("categoria", categoria));
        const data = await backendFetch<ArticleSearchResponseData>(`/assistant/articles/search?${params.toString()}`);
        setResults(data.results);
        setFacets(data.facets);
        setTotalIndexed(data.total_indexed);
        setTotalFiltered(data.total_filtered);
        setSelectedId(data.results[0]?.id ?? null);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Erro ao pesquisar artigos.");
        setResults([]);
        setSelectedId(null);
      } finally {
        setIsSearching(false);
      }
    },
    [selectedCanais, selectedCategorias]
  );

  useEffect(() => {
    if (!open) return;
    const id = window.setTimeout(() => inputRef.current?.focus(), 50);
    return () => window.clearTimeout(id);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const id = window.setTimeout(() => {
      void searchArticles(query);
    }, 220);
    return () => window.clearTimeout(id);
  }, [open, query, searchArticles]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose, open]);

  useEffect(() => {
    setArticleAskOpen(false);
    setArticleQuestion("");
    setArticleAnswer("");
    setArticleAskError(null);
  }, [selectedArticle?.id]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 px-3 py-4 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Pesquisa de artigos"
        className="flex h-[min(820px,92vh)] w-full max-w-6xl flex-col overflow-hidden rounded-2xl bg-white shadow-[0_24px_80px_rgba(15,23,42,0.24)]"
      >
        <div className="flex items-center gap-3 border-b border-slate-200 px-4 py-3 sm:px-5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-primary-lighter text-brand">
            <BookOpen className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-semibold text-slate-900">Artigos da base</h2>
            <p className="text-xs text-slate-500">
              {totalFiltered} de {totalIndexed} artigos
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            title="Fechar"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="border-b border-slate-200 px-4 py-3 sm:px-5">
          <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 transition-all focus-within:border-brand focus-within:bg-white focus-within:shadow-[0_0_0_3px_rgba(204,120,92,0.12)]">
            <Search className="h-4 w-4 shrink-0 text-slate-400" />
            <input
              ref={inputRef}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Pesquisar artigos..."
              className="min-w-0 flex-1 bg-transparent text-sm text-slate-800 outline-none placeholder:text-slate-400"
            />
            {isSearching && <Loader2 className="h-4 w-4 shrink-0 animate-spin text-brand" />}
          </div>

          <div className="mt-3 rounded-2xl border border-slate-200 bg-white px-3 py-3">
            <button
              type="button"
              onClick={() => setFiltersExpanded((expanded) => !expanded)}
              className="flex w-full items-center gap-2 text-left"
            >
              <Filter className="h-4 w-4 text-slate-400" />
              <span className="text-xs font-semibold text-slate-700">
                Filtros
                {activeFilterCount > 0 && (
                  <span className="ml-1 rounded-full bg-brand-primary-lighter px-2 py-0.5 text-[10px] text-brand-primary-dark">{activeFilterCount}</span>
                )}
              </span>
              <span className="ml-auto flex items-center gap-2">
                {!filtersExpanded && activeFilterCount > 0 && (
                  <span className="hidden max-w-[520px] truncate text-xs font-medium text-slate-500 sm:block">
                    {[...selectedCanais, ...selectedCategorias].join(", ")}
                  </span>
                )}
                {filtersExpanded ? <ChevronUp className="h-4 w-4 text-slate-400" /> : <ChevronDown className="h-4 w-4 text-slate-400" />}
              </span>
            </button>

            {filtersExpanded && (
              <div className="mt-3 space-y-3">
                {activeFilterCount > 0 && (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCanais([]);
                        setSelectedCategorias([]);
                      }}
                      className="flex items-center gap-1 rounded-full px-2 py-1 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Limpar
                    </button>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <span className="mr-1 shrink-0 text-[11px] font-semibold uppercase text-slate-400">Canal</span>
                  {facets.canais.map((facet: ArticleFacetValue) => {
                    const selected = selectedCanais.includes(facet.value);
                    return (
                      <button
                        key={facet.value}
                        type="button"
                        onClick={() => setSelectedCanais((current) => toggleValue(current, facet.value))}
                        className={cn(
                          "shrink-0 rounded-full border px-3 py-1 text-xs font-semibold transition-all",
                          selected
                            ? "border-brand bg-brand text-white shadow-[0_2px_8px_rgba(204,120,92,0.25)]"
                            : "border-slate-200 bg-slate-50 text-slate-600 hover:border-brand-primary-light hover:bg-brand-primary-lighter hover:text-brand-primary-dark"
                        )}
                      >
                        {facet.value}
                        <span className={cn("ml-1 font-medium", selected ? "text-white/70" : "text-slate-400")}>{facet.count}</span>
                      </button>
                    );
                  })}
                </div>

                <div>
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase text-slate-400">Tema</span>
                    <span className="text-[11px] font-medium text-slate-400">{facets.categorias.length} opções</span>
                  </div>
                  <div className="grid max-h-44 grid-cols-2 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-3 lg:grid-cols-4">
                    {facets.categorias.map((facet: ArticleFacetValue) => {
                      const selected = selectedCategorias.includes(facet.value);
                      return (
                        <button
                          key={facet.value}
                          type="button"
                          onClick={() => setSelectedCategorias((current) => toggleValue(current, facet.value))}
                          title={facet.value}
                          className={cn(
                            "flex min-h-8 items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left text-[11px] font-semibold leading-tight transition-all",
                            selected
                              ? "border-slate-800 bg-slate-900 text-white shadow-[0_2px_8px_rgba(15,23,42,0.18)]"
                              : "border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900"
                          )}
                        >
                          <span className="min-w-0 truncate">{facet.value}</span>
                          <span
                            className={cn(
                              "shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-bold",
                              selected ? "bg-white/15 text-slate-200" : "bg-white text-slate-400"
                            )}
                          >
                            {facet.count}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[360px_minmax(0,1fr)]">
          <aside className="min-h-0 border-b border-slate-200 md:border-b-0 md:border-r">
            <div className="h-full overflow-y-auto p-3">
              {error && <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}

              {!error && results.length === 0 && !isSearching && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-6 text-center text-sm text-slate-500">
                  Nenhum artigo encontrado.
                </div>
              )}

              <div className="space-y-2">
                {results.map((article) => {
                  const active = selectedArticle?.id === article.id;
                  return (
                    <button
                      key={article.id}
                      type="button"
                      onClick={() => setSelectedId(article.id)}
                      className={cn(
                        "w-full rounded-xl border px-3 py-3 text-left transition-all",
                        active
                          ? "border-brand bg-brand-primary-lighter shadow-[0_2px_10px_rgba(204,120,92,0.12)]"
                          : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50"
                      )}
                    >
                      <div className="flex items-start gap-2">
                        <FileText className={cn("mt-0.5 h-4 w-4 shrink-0", active ? "text-brand" : "text-slate-400")} />
                        <div className="min-w-0 flex-1">
                          <p className="line-clamp-2 text-sm font-semibold leading-snug text-slate-900">{article.titulo}</p>
                          <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-500">{article.excerpt}</p>
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {[article.canal, article.categoria].filter(Boolean).map((label) => (
                              <span
                                key={label}
                                className="rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-medium text-slate-500"
                              >
                                {label}
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </aside>

          <main className="min-h-0 overflow-y-auto">
            {selectedArticle ? (
              <article className="relative mx-auto max-w-3xl px-5 py-5 sm:px-7">
                <div className="absolute right-5 top-5 z-10 sm:right-7">
                  <button
                    type="button"
                    onClick={() => setArticleAskOpen((current) => !current)}
                    title="Perguntar para o assistente sobre este artigo"
                    className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-full border border-brand-primary-light bg-brand-primary-lighter shadow-[0_4px_18px_rgba(204,120,92,0.18)] transition-all hover:scale-105 hover:bg-brand-primary-light"
                  >
                    <OttoAvatar size={38} />
                  </button>

                  {articleAskOpen && (
                    <div className="absolute right-0 mt-3 w-[min(360px,calc(100vw-2rem))] rounded-2xl border border-slate-200 bg-white p-3 shadow-[0_18px_60px_rgba(15,23,42,0.22)]">
                      <div className="mb-2 flex items-center gap-2">
                        <div className="h-8 w-8 overflow-hidden rounded-full bg-brand-primary-lighter">
                          <OttoAvatar size={28} />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-900">Assistente sobre este artigo</p>
                          <p className="truncate text-[11px] text-slate-500">{selectedArticle.titulo}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setArticleAskOpen(false)}
                          title="Fechar pergunta"
                          className="ml-auto rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>

                      <textarea
                        value={articleQuestion}
                        onChange={(event) => setArticleQuestion(event.target.value)}
                        placeholder="Descreva a situação e pergunte se se enquadra..."
                        rows={3}
                        className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 outline-none transition-all placeholder:text-slate-400 focus:border-brand focus:bg-white focus:ring-2 focus:ring-brand-primary-light"
                      />

                      <div className="mt-2 flex justify-end">
                        <button
                          type="button"
                          onClick={() => void askAboutArticle()}
                          disabled={articleQuestion.trim().length < 3 || isAskingArticle}
                          className={cn(
                            "flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-all",
                            articleQuestion.trim().length >= 3 && !isAskingArticle
                              ? "bg-brand text-white hover:bg-brand-primary-dark"
                              : "bg-slate-100 text-slate-400"
                          )}
                        >
                          {isAskingArticle ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                          Perguntar
                        </button>
                      </div>

                      {articleAskError && (
                        <div className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                          {articleAskError}
                        </div>
                      )}

                      {articleAnswer && (
                        <div className="mt-3 max-h-56 overflow-y-auto rounded-xl border border-brand-primary-light bg-brand-primary-lighter px-3 py-2">
                          <ReactMarkdown
                            remarkPlugins={[remarkGfm]}
                            components={{
                              p: ({ children }) => <p className="mb-2 text-xs leading-6 text-slate-700 last:mb-0">{children}</p>,
                              ul: ({ children }) => <ul className="mb-2 list-disc space-y-1 pl-4 text-xs leading-6 text-slate-700">{children}</ul>,
                              ol: ({ children }) => <ol className="mb-2 list-decimal space-y-1 pl-4 text-xs leading-6 text-slate-700">{children}</ol>,
                              strong: ({ children }) => <strong className="font-semibold text-slate-900">{children}</strong>,
                            }}
                          >
                            {articleAnswer}
                          </ReactMarkdown>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <div className="mb-4 flex flex-wrap items-center gap-2 pr-16">
                  {[selectedArticle.canal, selectedArticle.categoria, selectedArticle.subcategoria]
                    .filter(Boolean)
                    .map((label) => (
                      <span key={label} className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
                        {label}
                      </span>
                    ))}
                </div>

                <h1 className="pr-16 text-2xl font-bold leading-tight text-slate-950">{selectedArticle.titulo}</h1>

                {selectedArticle.macro_principal && (
                  <div className="mt-4 flex items-start gap-2 rounded-xl border border-brand-primary-light bg-brand-primary-lighter px-3 py-2 text-sm text-brand-primary-dark">
                    <Tag className="mt-0.5 h-4 w-4 shrink-0" />
                    <span className="font-medium">{selectedArticle.macro_principal}</span>
                  </div>
                )}

                <div className="mt-5 border-t border-slate-200 pt-5">
                  <ReactMarkdown
                    remarkPlugins={[remarkGfm]}
                    components={{
                      h1: ({ children }) => <h2 className="mb-3 text-xl font-bold text-slate-950">{children}</h2>,
                      h2: ({ children }) => <h3 className="mb-2 mt-5 text-base font-bold text-slate-900">{children}</h3>,
                      h3: ({ children }) => <h4 className="mb-2 mt-4 text-sm font-semibold text-slate-800">{children}</h4>,
                      p: ({ children }) => <p className="mb-3 text-sm leading-7 text-slate-700">{children}</p>,
                      ul: ({ children }) => <ul className="mb-3 list-disc space-y-1 pl-5 text-sm leading-7 text-slate-700">{children}</ul>,
                      ol: ({ children }) => <ol className="mb-3 list-decimal space-y-1 pl-5 text-sm leading-7 text-slate-700">{children}</ol>,
                      li: ({ children }) => <li>{children}</li>,
                      strong: ({ children }) => <strong className="font-semibold text-slate-900">{children}</strong>,
                      code: ({ children }) => <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-800">{children}</code>,
                      blockquote: ({ children }) => (
                        <blockquote className="my-3 border-l-4 border-brand-primary-light pl-3 text-sm italic text-slate-600">{children}</blockquote>
                      ),
                    }}
                  >
                    {selectedContent}
                  </ReactMarkdown>
                </div>
              </article>
            ) : (
              <div className="flex h-full items-center justify-center px-4 text-sm text-slate-500">Selecione um artigo para leitura.</div>
            )}
          </main>
        </div>
      </div>
    </div>
  );
}
