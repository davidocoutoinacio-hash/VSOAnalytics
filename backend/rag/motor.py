"""Motor de retrieval por tenant: FAISS + BM25 + reranker + cache. Porta de
outro serviço interno, simplificado -- todo motor aqui sempre tem um tenant_id real
(não existe o modo legado single-tenant do projeto de origem), e não há LLM local (o motor de
chamada de LLM, com suporte a OpenRouter/DeepSeek, fica em rag/llm_engine.py)."""

from __future__ import annotations

import copy
import logging
import os
import pickle
from pathlib import Path
from typing import Any, Optional

import faiss
import numpy as np
from sentence_transformers import SentenceTransformer

from rag.channel_rules import filter_macros_by_channel, filter_results_by_channel, select_target_channel
from rag.knowledge_chunking import normalizar_chunks, tokenizar_bm25
from rag.prompt_loader import montar_system_prompt

logger = logging.getLogger("rag.motor")

BACKEND_DIR = Path(__file__).resolve().parent.parent
TENANTS_DIR = BACKEND_DIR / "data" / "tenants"

EMBED_MODEL = os.getenv("RAG_EMBED_MODEL", "paraphrase-multilingual-mpnet-base-v2")
RERANKER_MODEL = os.getenv("RAG_RERANKER_MODEL", "BAAI/bge-reranker-v2-m3")
TOP_K = int(os.getenv("RAG_TOP_K", "3"))
TOP_K_INITIAL = int(os.getenv("RAG_TOP_K_INITIAL", "20"))
USE_RERANKER = os.getenv("RAG_USE_RERANKER", "true").lower() == "true"
USE_BM25 = os.getenv("RAG_USE_BM25", "true").lower() == "true"
BM25_WEIGHT = float(os.getenv("RAG_BM25_WEIGHT", "0.3"))
MAX_CONTEXT_CHARS = int(os.getenv("RAG_MAX_CONTEXT_CHARS", "4500"))
RETRIEVAL_CACHE_SIZE = int(os.getenv("RAG_RETRIEVAL_CACHE_SIZE", "256"))


class MotorRAG:
    def __init__(self, tenant_id: str, shared_resources: Any = None):
        """shared_resources (rag.tenant_registry.SharedResources), quando fornecido, injeta o
        embedder/reranker de processo inteiro — este motor nunca carrega os próprios nesse caso."""
        self.tenant_id = tenant_id
        tenant_dir = TENANTS_DIR / tenant_id
        self._index_path = str(tenant_dir / "faiss.index")
        self._chunks_path = str(tenant_dir / "chunks.pkl")
        self._bm25_path = str(tenant_dir / "bm25.pkl")

        self._shared_resources = shared_resources
        self._embedder: Optional[SentenceTransformer] = shared_resources.embedder if shared_resources else None
        self._index: Optional[faiss.Index] = None
        self._chunks: Optional[list] = None
        self._reranker = shared_resources.reranker if shared_resources else None
        self._bm25 = None
        self._bm25_corpus = None
        self._loaded = False
        self._retrieval_cache: dict[tuple, list] = {}
        self._system_prompt: str | None = None

    def carregar(self) -> None:
        if self._loaded:
            return
        logger.info(f"Carregando motor RAG (tenant={self.tenant_id})...")
        if self._embedder is None:
            self._carregar_embedder()
        self._carregar_faiss()
        self._carregar_bm25()
        if self._reranker is None and self._shared_resources is None:
            self._carregar_reranker()
        self._loaded = True
        logger.info("Motor RAG pronto.")

    def set_branding(self, assistant_name: str = "Sandrinho o Analista", persona_blurb: str | None = None) -> None:
        self._system_prompt = montar_system_prompt(assistant_name, persona_blurb)

    def _system_prompt_ativo(self) -> str:
        if self._system_prompt is None:
            self.set_branding()
        return self._system_prompt

    def _carregar_embedder(self) -> None:
        logger.info(f"Embedder: {EMBED_MODEL} (CPU)")
        self._embedder = SentenceTransformer(EMBED_MODEL)

    def _carregar_faiss(self) -> None:
        if not os.path.exists(self._index_path) or not os.path.exists(self._chunks_path):
            raise FileNotFoundError(
                f"Índice não encontrado para o tenant '{self.tenant_id}' ({self._index_path}). "
                "Publique artigos e reindexe pela área administrativa."
            )
        logger.info(f"FAISS: {self._index_path} ({faiss.read_index(self._index_path).ntotal} vetores)")
        self._index = faiss.read_index(self._index_path)
        with open(self._chunks_path, "rb") as f:
            self._chunks = normalizar_chunks(pickle.load(f))

    def _carregar_bm25(self) -> None:
        if not USE_BM25:
            logger.info("BM25: desativado")
            return
        if not os.path.exists(self._bm25_path):
            logger.warning(f"BM25: {self._bm25_path} não encontrado. Reindexe pela área administrativa.")
            return
        try:
            with open(self._bm25_path, "rb") as f:
                dados = pickle.load(f)
            self._bm25 = dados["bm25"]
            self._bm25_corpus = dados["corpus"]
            logger.info(f"BM25: carregado ({len(self._bm25_corpus)} docs)")
        except Exception as e:
            logger.warning(f"BM25: erro ao carregar: {e}")

    def _carregar_reranker(self) -> None:
        if not USE_RERANKER:
            logger.info("Reranker: desativado")
            return
        try:
            from sentence_transformers import CrossEncoder
            logger.info(f"Reranker: {RERANKER_MODEL}")
            self._reranker = CrossEncoder(RERANKER_MODEL, max_length=512)
        except Exception as e:
            logger.warning(f"Reranker: erro ao carregar ({e}). Continuando sem re-rank.")
            self._reranker = None

    @staticmethod
    def _tokenizar_bm25(texto: str) -> list:
        return tokenizar_bm25(texto)

    def _buscar_bm25(self, pergunta: str, top_k: int) -> list:
        if self._bm25 is None:
            return []
        tokens = self._tokenizar_bm25(pergunta)
        if not tokens:
            return []
        scores = self._bm25.get_scores(tokens)
        max_score = float(scores.max()) if len(scores) else 1.0
        if max_score == 0:
            return []
        top_indices = np.argsort(scores)[::-1][:top_k]
        return [(int(idx), float(scores[idx]) / max_score) for idx in top_indices if scores[idx] > 0]

    def _buscar_faiss(self, pergunta: str, top_k: int) -> list:
        vetor = self._embedder.encode([pergunta], convert_to_numpy=True).astype(np.float32)
        distancias, indices = self._index.search(vetor, k=top_k)
        resultados = []
        for dist, idx in zip(distancias[0], indices[0]):
            if idx >= 0:
                score = 1.0 / (1.0 + float(dist))
                resultados.append((int(idx), score))
        if resultados:
            max_s = max(s for _, s in resultados)
            resultados = [(idx, s / max_s) for idx, s in resultados]
        return resultados

    def _fundir_resultados(self, faiss_res: list, bm25_res: list) -> list:
        scores = {}
        for idx, score in faiss_res:
            scores[idx] = scores.get(idx, 0.0) + (1 - BM25_WEIGHT) * score
        for idx, score in bm25_res:
            scores[idx] = scores.get(idx, 0.0) + BM25_WEIGHT * score
        return sorted(scores.items(), key=lambda x: -x[1])

    def _rerank(self, pergunta: str, candidatos: list, top_k: int) -> list:
        if self._reranker is None or not candidatos:
            return candidatos[:top_k]
        pares = [(pergunta, self._chunks[idx].get("texto", "")) for idx, _ in candidatos]
        novos_scores = self._reranker.predict(pares)
        reordenados = sorted(zip(candidatos, novos_scores), key=lambda x: -x[1])
        return [(c[0][0], float(c[1])) for c in reordenados[:top_k]]

    def _agrupar_candidatos_por_artigo(self, candidatos: list) -> list:
        agrupados = {}
        for idx, score in candidatos:
            meta = self._chunks[idx].get("meta", {})
            article_id = meta.get("article_id") or meta.get("parent_id") or meta.get("id") or idx
            atual = agrupados.get(article_id)
            if atual is None or score > atual[1]:
                agrupados[article_id] = (idx, score)
        return sorted(agrupados.values(), key=lambda item: -item[1])

    def buscar_contexto(self, pergunta: str, top_k: int = TOP_K, canal_filtro: str | None = None) -> list:
        cache_key = (pergunta.strip().lower(), top_k, canal_filtro, TOP_K_INITIAL, USE_BM25, USE_RERANKER)
        if cache_key in self._retrieval_cache:
            return copy.deepcopy(self._retrieval_cache[cache_key])

        pool = TOP_K_INITIAL * 2 if canal_filtro else TOP_K_INITIAL

        faiss_res = self._buscar_faiss(pergunta, top_k=pool)
        bm25_res = self._buscar_bm25(pergunta, top_k=pool) if self._bm25 else []

        if canal_filtro:
            faiss_res = [(idx, s) for idx, s in faiss_res if self._chunks[idx].get("meta", {}).get("canal") == canal_filtro]
            bm25_res = [(idx, s) for idx, s in bm25_res if self._chunks[idx].get("meta", {}).get("canal") == canal_filtro]

        candidatos = self._fundir_resultados(faiss_res, bm25_res)

        if self._reranker:
            candidatos = self._rerank(pergunta, candidatos[:TOP_K_INITIAL], top_k=top_k * 4)

        candidatos = self._agrupar_candidatos_por_artigo(candidatos)

        resultados = []
        for idx, score in candidatos:
            chunk = self._chunks[idx]
            meta = chunk.get("meta", {})
            if canal_filtro and meta.get("canal") != canal_filtro:
                continue
            faiss_score = next((s for i, s in faiss_res if i == idx), None)
            bm25_score = next((s for i, s in bm25_res if i == idx), None)
            resultados.append({
                "chunk": chunk,
                "meta": meta,
                "canal": meta.get("canal"),
                "categoria": meta.get("categoria"),
                "titulo": meta.get("titulo"),
                "distancia": round(1.0 - score, 4),
                "relevancia": round(score, 4),
                "score_faiss": round(faiss_score, 4) if faiss_score is not None else None,
                "score_bm25": round(bm25_score, 4) if bm25_score is not None else None,
            })
            if len(resultados) >= top_k:
                break

        if len(self._retrieval_cache) >= RETRIEVAL_CACHE_SIZE:
            self._retrieval_cache.pop(next(iter(self._retrieval_cache)))
        self._retrieval_cache[cache_key] = copy.deepcopy(resultados)
        return resultados

    @staticmethod
    def _montar_contexto(resultados: list) -> str:
        partes = []
        for i, r in enumerate(resultados, 1):
            meta = r.get("meta", r.get("chunk", {}).get("meta", {}))
            bloco = [f"[Referência {i}]"]
            for campo, label in [
                ("canal", "Canal"),
                ("categoria", "Categoria"),
                ("titulo", "Assunto"),
                ("resumo", "Resumo"),
                ("orientacao_cliente", "Orientações ao cliente"),
                ("orientacoes_internas", "Orientações internas"),
                ("registro_atendimento", "Registro do atendimento"),
                ("titulo_atendimento", "Título do atendimento"),
                ("observacao_adicional", "Observação adicional"),
                ("condicoes_necessarias", "Condições necessárias"),
                ("perguntas_de_triagem", "Perguntas de triagem"),
                ("palavras_chave", "Palavras-chave"),
            ]:
                valor = meta.get(campo)
                if valor:
                    if isinstance(valor, list):
                        valor = " | ".join(valor)
                    bloco.append(f"{label}: {valor}")
            if meta.get("macros"):
                bloco.append(f"Macros: {' | '.join(meta['macros'])}")
            if meta.get("macro_principal"):
                bloco.append(f"Macro principal: {meta['macro_principal']}")
            conteudo = r.get("chunk", {}).get("conteudo")
            if conteudo and conteudo != meta.get("resumo") and conteudo != meta.get("orientacoes_internas"):
                bloco.append(f"Conteúdo do artigo: {conteudo}")
            partes.append("\n".join(bloco))

        if MAX_CONTEXT_CHARS > 0:
            retidos = []
            total = 0
            for parte in partes:
                tamanho = len(parte) + 2
                if total + tamanho > MAX_CONTEXT_CHARS and retidos:
                    break
                retidos.append(parte)
                total += tamanho
            partes = retidos
        return "\n\n".join(partes)
