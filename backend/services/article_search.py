"""Busca de artigos dentro do chat do assistente (Fase 6) -- filtro simples por
substring/ocorrência de token sobre os artigos publicados do tenant, sem usar o índice
FAISS/BM25 (backend/rag/). Não é recall semântico, é "navegar/filtrar artigos" -- a mesma
abordagem usada na origem que este recurso foi portado de (outro serviço interno), que também não usa o
índice vetorial pra essa busca."""

from __future__ import annotations

import re
import uuid
from collections import Counter

from sqlalchemy import select
from sqlalchemy.orm import Session

from models.knowledge import KnowledgeArticle


def _tokenize(text: str) -> list[str]:
    return [t for t in re.findall(r"[a-zà-ú0-9]+", text.lower()) if len(t) > 2]


def _score(article: KnowledgeArticle, tokens: list[str]) -> float:
    if not tokens:
        return 0.0
    weighted_fields = [
        (article.titulo or "", 3.0),
        (" ".join(article.palavras_chave or []), 2.5),
        (article.resumo or "", 2.0),
        (article.orientacao_cliente or "", 1.0),
        (article.orientacoes_internas or "", 1.0),
    ]
    score = 0.0
    for text, weight in weighted_fields:
        normalized = text.lower()
        for token in tokens:
            score += normalized.count(token) * weight
    return score


def _excerpt(article: KnowledgeArticle) -> str:
    text = article.resumo or article.orientacoes_internas or article.orientacao_cliente or ""
    text = text.strip()
    return text[:200] + ("…" if len(text) > 200 else "")


def _full_markdown(article: KnowledgeArticle) -> str:
    """Corpo em markdown pra leitura completa do artigo (modal de busca) -- une as seções em
    um único documento, com um H1 do título que o frontend descarta antes de renderizar."""
    partes = [f"# {article.titulo}"]
    sections = [
        (article.resumo, None),
        (article.orientacao_cliente, "Orientação ao cliente"),
        (article.orientacoes_internas, "Orientações internas"),
        (article.registro_atendimento, "Registro do atendimento"),
        (article.titulo_atendimento, "Título do atendimento"),
        (article.observacao_adicional, "Observação adicional"),
    ]
    for text, label in sections:
        if not text:
            continue
        partes.append(f"## {label}\n\n{text}" if label else text)
    return "\n\n".join(partes)


def _facet_counts(values: list[str]) -> list[dict]:
    counter = Counter(values)
    return [{"value": value, "count": count} for value, count in sorted(counter.items())]


def search_articles(
    db: Session, tenant_id: uuid.UUID, query: str, canal: str | None, categoria: str | None
) -> dict:
    base = select(KnowledgeArticle).where(
        KnowledgeArticle.tenant_id == tenant_id,
        KnowledgeArticle.status == "published",
        KnowledgeArticle.deleted_at.is_(None),
    )
    all_published = db.scalars(base).all()

    facets = {
        "canais": _facet_counts([a.canal for a in all_published if a.canal]),
        "categorias": _facet_counts([a.categoria for a in all_published if a.categoria]),
        "subcategorias": _facet_counts([a.subcategoria for a in all_published if a.subcategoria]),
    }

    filtered = all_published
    if canal:
        filtered = [a for a in filtered if a.canal == canal]
    if categoria:
        filtered = [a for a in filtered if a.categoria == categoria]

    tokens = _tokenize(query)
    if tokens:
        scored = [(a, _score(a, tokens)) for a in filtered]
        scored = [(a, s) for a, s in scored if s > 0]
        scored.sort(key=lambda pair: -pair[1])
        results = scored
    else:
        results = [(a, 0.0) for a in sorted(filtered, key=lambda a: a.titulo)]

    return {
        "query": query,
        "total_indexed": len(all_published),
        "total_filtered": len(filtered),
        "facets": facets,
        "results": [
            {
                "id": str(a.id),
                "titulo": a.titulo,
                "resumo": a.resumo or "",
                "excerpt": _excerpt(a),
                "content": _full_markdown(a),
                "canal": a.canal,
                "categoria": a.categoria,
                "subcategoria": a.subcategoria,
                "macro_principal": a.macro_principal,
                "macros": a.macros or [],
                "palavras_chave": a.palavras_chave or [],
                "score": round(score, 2),
            }
            for a, score in results
        ],
    }


def pick_relevant_snippet(article: KnowledgeArticle, question: str, max_chars: int = 1000) -> str:
    """Heurística simples de overlap de palavras-chave -- pega as seções do artigo com mais
    tokens da pergunta em comum, sem precisar de embeddings pra uma única pergunta pontual."""
    tokens = set(_tokenize(question))
    sections = [
        ("Resumo", article.resumo),
        ("Orientação ao cliente", article.orientacao_cliente),
        ("Orientações internas", article.orientacoes_internas),
        ("Registro do atendimento", article.registro_atendimento),
        ("Observação adicional", article.observacao_adicional),
    ]
    scored_sections = []
    for label, text in sections:
        if not text:
            continue
        section_tokens = set(_tokenize(text))
        overlap = len(tokens & section_tokens)
        scored_sections.append((overlap, label, text))
    scored_sections.sort(key=lambda t: -t[0])

    partes = [f"{label}: {text}" for _, label, text in scored_sections[:3]]
    snippet = "\n".join(partes)
    return snippet[:max_chars]
