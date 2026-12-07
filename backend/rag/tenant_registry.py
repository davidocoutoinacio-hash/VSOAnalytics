"""Registry de motores RAG por tenant.

Não existe equivalente a "WHERE tenant_id=" para FAISS/BM25 -- por isso tenant_id é
sempre um parâmetro explícito e obrigatório nesta camada (get_or_load levanta erro se
vier vazio). SharedResources carrega os modelos de peso (embedder, cross-encoder) UMA
VEZ por processo; cada tenant só carrega seu próprio índice/chunks/bm25 em disco.
"""

from __future__ import annotations

import logging
import os
import threading
from collections import OrderedDict

from rag.motor import EMBED_MODEL, RERANKER_MODEL, USE_RERANKER, MotorRAG

logger = logging.getLogger("rag.tenant_registry")

MAX_RESIDENT_TENANT_INDICES = int(os.getenv("RAG_MAX_RESIDENT_TENANT_INDICES", "150"))


class SharedResources:
    """Modelos de peso compartilhados por todos os tenants -- só pesos, sem estado de corpus."""

    def __init__(self) -> None:
        from sentence_transformers import CrossEncoder, SentenceTransformer

        logger.info(f"SharedResources: carregando embedder ({EMBED_MODEL})")
        self.embedder = SentenceTransformer(EMBED_MODEL)

        self.reranker = None
        if USE_RERANKER:
            try:
                logger.info(f"SharedResources: carregando reranker ({RERANKER_MODEL})")
                self.reranker = CrossEncoder(RERANKER_MODEL, max_length=512)
            except Exception as e:
                logger.warning(f"SharedResources: reranker indisponível ({e}). Seguindo sem re-rank.")


class TenantMotorRegistry:
    """LRU de instâncias MotorRAG por tenant_id."""

    def __init__(self, max_resident: int = MAX_RESIDENT_TENANT_INDICES) -> None:
        self._shared: SharedResources | None = None
        self._max_resident = max_resident
        self._motors: "OrderedDict[str, MotorRAG]" = OrderedDict()
        self._registry_lock = threading.Lock()
        self._tenant_locks: dict[str, threading.Lock] = {}

    @property
    def shared(self) -> SharedResources:
        if self._shared is None:
            self.carregar()
        return self._shared

    def carregar(self) -> None:
        """Aquece os modelos compartilhados. Idempotente."""
        if self._shared is None:
            self._shared = SharedResources()

    def _lock_for(self, tenant_id: str) -> threading.Lock:
        with self._registry_lock:
            lock = self._tenant_locks.get(tenant_id)
            if lock is None:
                lock = threading.Lock()
                self._tenant_locks[tenant_id] = lock
            return lock

    def get_or_load(self, tenant_id: str) -> MotorRAG:
        if not tenant_id:
            raise ValueError("tenant_id é obrigatório — não existe valor default seguro.")

        with self._registry_lock:
            motor = self._motors.get(tenant_id)
            if motor is not None:
                self._motors.move_to_end(tenant_id)
                return motor

        if self._shared is None:
            self.carregar()

        # Lock por tenant (não global): evita que duas requisições simultâneas pro mesmo
        # tenant frio disparem duas cargas ao mesmo tempo ("thundering herd").
        with self._lock_for(tenant_id):
            with self._registry_lock:
                motor = self._motors.get(tenant_id)
                if motor is not None:
                    self._motors.move_to_end(tenant_id)
                    return motor

            motor = MotorRAG(tenant_id=tenant_id, shared_resources=self._shared)
            motor.carregar()

            with self._registry_lock:
                self._motors[tenant_id] = motor
                self._motors.move_to_end(tenant_id)
                while len(self._motors) > self._max_resident:
                    despejado_id, _ = self._motors.popitem(last=False)
                    logger.info(f"TenantMotorRegistry: despejando tenant '{despejado_id}' (LRU)")

            return motor

    def invalidate(self, tenant_id: str) -> None:
        """Remove o motor residente de um tenant -- usar após reindexação, para a próxima
        requisição recarregar do disco em vez de servir um índice desatualizado."""
        with self._registry_lock:
            self._motors.pop(tenant_id, None)
            self._tenant_locks.pop(tenant_id, None)


registry = TenantMotorRegistry()
