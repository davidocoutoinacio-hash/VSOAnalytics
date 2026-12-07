"""Indexação: única implementação de "construir FAISS+BM25 de um tenant" -- constrói em
arquivos temporários e faz rename atômico (uma busca em andamento nunca lê um índice pela
metade), e invalida o tenant no TenantMotorRegistry pra próxima requisição carregar a
versão nova do disco."""

from __future__ import annotations

import logging
import os
import pickle
import tempfile
import uuid

import faiss
import numpy as np
from rank_bm25 import BM25Okapi
from sqlalchemy import select
from sqlalchemy.orm import Session

from models.knowledge import KnowledgeArticle
from rag.knowledge_chunking import _semantic_chunks_from_article, artigo_para_texto_semantico, tokenizar_bm25
from rag.motor import TENANTS_DIR

logger = logging.getLogger("rag.indexing")


def _article_to_chunks(article: KnowledgeArticle) -> list[dict]:
    meta = {
        "id": str(article.id),
        "canal": article.canal or "",
        "categoria": article.categoria or "",
        "titulo": article.titulo or "",
        "resumo": article.resumo or "",
        "orientacao_cliente": article.orientacao_cliente or "",
        "orientacoes_internas": article.orientacoes_internas or "",
        "registro_atendimento": article.registro_atendimento or "",
        "titulo_atendimento": article.titulo_atendimento or "",
        "observacao_adicional": article.observacao_adicional or "",
        "macro_principal": article.macro_principal or "",
        "macros": article.macros or [],
        "condicoes_necessarias": article.condicoes_necessarias or [],
        "perguntas_de_triagem": article.perguntas_de_triagem or [],
        "palavras_chave": article.palavras_chave or [],
    }
    conteudo = meta["orientacoes_internas"] or meta["resumo"] or ""
    item = {"id": meta["id"], "conteudo": conteudo, "meta": meta}
    item["texto"] = artigo_para_texto_semantico({**meta, "conteudo": conteudo})
    return _semantic_chunks_from_article(item)


def build_tenant_index_from_chunks(tenant_id: str, chunks: list[dict], embedder, dest_dir: str | None = None) -> dict:
    """Constrói e persiste (atomicamente) o índice de um tenant a partir de chunks já
    processados. Retorna os objetos construídos, prontos pra uso imediato em memória."""
    if not tenant_id:
        raise ValueError("tenant_id é obrigatório.")
    if not chunks:
        raise ValueError(f"Nenhum chunk para indexar (tenant '{tenant_id}').")

    textos = [c["texto"] for c in chunks]
    if not any(textos):
        raise ValueError(f"Chunks sem conteúdo (tenant '{tenant_id}').")

    embeddings = embedder.encode(textos, convert_to_numpy=True).astype(np.float32)
    index = faiss.IndexFlatL2(embeddings.shape[1])
    index.add(embeddings)

    bm25_corpus = [tokenizar_bm25(t) for t in textos]
    bm25 = BM25Okapi(bm25_corpus)

    tenant_dir = dest_dir or str(TENANTS_DIR / tenant_id)
    os.makedirs(tenant_dir, exist_ok=True)

    with tempfile.TemporaryDirectory(dir=tenant_dir) as tmp:
        idx_tmp = os.path.join(tmp, "faiss.index")
        chunks_tmp = os.path.join(tmp, "chunks.pkl")
        bm25_tmp = os.path.join(tmp, "bm25.pkl")

        faiss.write_index(index, idx_tmp)
        with open(chunks_tmp, "wb") as f:
            pickle.dump(chunks, f)
        with open(bm25_tmp, "wb") as f:
            pickle.dump({"bm25": bm25, "corpus": textos}, f)

        os.replace(idx_tmp, os.path.join(tenant_dir, "faiss.index"))
        os.replace(chunks_tmp, os.path.join(tenant_dir, "chunks.pkl"))
        os.replace(bm25_tmp, os.path.join(tenant_dir, "bm25.pkl"))

    from rag.tenant_registry import registry

    registry.invalidate(tenant_id)
    logger.info(f"Índice reconstruído para tenant '{tenant_id}': {len(chunks)} chunks")

    return {"index": index, "chunks": chunks, "bm25": bm25, "bm25_corpus": textos}


def reindex_tenant(db: Session, tenant_id: uuid.UUID) -> int:
    """Busca os artigos publicados de um tenant no Postgres e reconstrói o índice.
    Retorna o número de chunks indexados."""
    from rag.tenant_registry import registry

    articles = db.scalars(
        select(KnowledgeArticle)
        .where(
            KnowledgeArticle.tenant_id == tenant_id,
            KnowledgeArticle.status == "published",
            KnowledgeArticle.deleted_at.is_(None),
        )
        .order_by(KnowledgeArticle.canal, KnowledgeArticle.categoria, KnowledgeArticle.titulo)
    ).all()

    if not articles:
        raise ValueError(
            f"Nenhum artigo publicado encontrado para o tenant '{tenant_id}' — "
            "publique ao menos um artigo antes de reindexar."
        )

    chunks: list[dict] = []
    for article in articles:
        chunks.extend(_article_to_chunks(article))

    embedder = registry.shared.embedder
    resultado = build_tenant_index_from_chunks(str(tenant_id), chunks, embedder)
    return len(resultado["chunks"])
