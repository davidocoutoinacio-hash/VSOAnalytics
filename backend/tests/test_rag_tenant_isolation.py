"""Verifica que a busca RAG nunca vaza conteúdo entre tenants.

Porte de outro serviço interno -- não existe equivalente a
"WHERE tenant_id=" para FAISS/BM25, o isolamento inteiro depende do tenant_id ser roteado
corretamente em cada camada (MotorRAG, TenantMotorRegistry, LlmRagEngine). Os dois
tenants sintéticos abaixo têm vocabulário propositalmente sobreposto (mesmo assunto,
"garantia estendida eletronico") justamente para que um vazamento de isolamento apareça
como resultado cruzado, não fique mascarado por conteúdos completamente diferentes.

Nome de arquivo deliberadamente diferente de tests/test_tenant_isolation.py (já existente,
cobre o guard ORM-level genérico do Vora -- coisa diferente, ver aquele arquivo).
"""

from __future__ import annotations

import sys
import zlib
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import numpy as np
import pytest

from rag.indexing import build_tenant_index_from_chunks
from rag.llm_engine import LlmRagEngine
from rag.tenant_registry import SharedResources, TenantMotorRegistry


class FakeEmbedder:
    """Bag-of-words hasheado, determinístico, sem download de modelo real.

    O que este teste verifica é ROTEAMENTO de tenant_id/paths, não qualidade de
    embedding -- um embedder real tornaria o teste lento e dependente de rede sem
    ganhar nada em cobertura do que realmente importa aqui.
    """

    DIM = 32

    def encode(self, texts, convert_to_numpy=True):
        vecs = np.zeros((len(texts), self.DIM), dtype=np.float32)
        for i, texto in enumerate(texts):
            for tok in texto.lower().split():
                vecs[i, zlib.crc32(tok.encode()) % self.DIM] += 1.0
        normas = np.linalg.norm(vecs, axis=1, keepdims=True)
        normas[normas == 0] = 1.0
        return vecs / normas


def _chunk(article_id: str, canal: str, categoria: str, titulo: str, texto: str, macro: str) -> dict:
    return {
        "texto": texto,
        "conteudo": texto,
        "meta": {
            "id": article_id,
            "article_id": article_id,
            "canal": canal,
            "categoria": categoria,
            "titulo": titulo,
            "resumo": titulo,
            "macros": [macro],
            "macro_principal": macro,
        },
    }


TENANT_A_CHUNKS = [
    _chunk(
        "a-garantia-1", "1P SITE", "Garantia", "Garantia estendida eletronico",
        "Garantia estendida para produtos eletronicos da EmpresaA cobre 12 meses adicionais.",
        "EMPRESA_A::Garantia::Eletronico",
    ),
    _chunk(
        "a-troca-1", "1P SITE", "Troca", "Troca de produto EmpresaA",
        "Troca de produto EmpresaA em ate 7 dias corridos apos recebimento.",
        "EMPRESA_A::Troca::Padrao",
    ),
]

TENANT_B_CHUNKS = [
    _chunk(
        "b-garantia-1", "1P SITE", "Garantia", "Garantia estendida eletronico",
        "Garantia estendida para produtos eletronicos da EmpresaB cobre 24 meses adicionais.",
        "EMPRESA_B::Garantia::Eletronico",
    ),
    _chunk(
        "b-troca-1", "1P SITE", "Troca", "Troca de produto EmpresaB",
        "Troca de produto EmpresaB em ate 15 dias corridos apos recebimento.",
        "EMPRESA_B::Troca::Padrao",
    ),
]


@pytest.fixture
def fake_shared() -> SharedResources:
    shared = SharedResources.__new__(SharedResources)  # bypass __init__ (não carrega modelo real)
    shared.embedder = FakeEmbedder()
    shared.reranker = None
    return shared


@pytest.fixture
def tenant_registry(monkeypatch, tmp_path, fake_shared) -> TenantMotorRegistry:
    monkeypatch.setattr("rag.motor.TENANTS_DIR", tmp_path)
    monkeypatch.setattr("rag.indexing.TENANTS_DIR", tmp_path)

    for tenant_id, chunks in [("tenant-a", TENANT_A_CHUNKS), ("tenant-b", TENANT_B_CHUNKS)]:
        build_tenant_index_from_chunks(tenant_id, chunks, fake_shared.embedder)

    reg = TenantMotorRegistry()
    reg._shared = fake_shared
    monkeypatch.setattr("rag.tenant_registry.registry", reg)
    return reg


def _ids(resultados: list[dict]) -> set[str]:
    return {r["meta"]["id"] for r in resultados}


def test_get_or_load_isola_indices_por_tenant(tenant_registry):
    motor_a = tenant_registry.get_or_load("tenant-a")
    motor_b = tenant_registry.get_or_load("tenant-b")

    assert motor_a is not motor_b
    assert motor_a.tenant_id == "tenant-a"
    assert motor_b.tenant_id == "tenant-b"

    resultados_a = motor_a.buscar_contexto("garantia estendida eletronico", top_k=5)
    resultados_b = motor_b.buscar_contexto("garantia estendida eletronico", top_k=5)

    assert "a-garantia-1" in _ids(resultados_a)
    assert "b-garantia-1" in _ids(resultados_b)
    assert not (_ids(resultados_a) & {"b-garantia-1", "b-troca-1"})
    assert not (_ids(resultados_b) & {"a-garantia-1", "a-troca-1"})


def test_get_or_load_rejeita_tenant_id_vazio(tenant_registry):
    with pytest.raises(ValueError):
        tenant_registry.get_or_load("")
    with pytest.raises(ValueError):
        tenant_registry.get_or_load(None)


def test_engine_isola_tenant_na_busca(tenant_registry):
    engine = LlmRagEngine()

    resultados_a = engine.buscar_contexto("garantia estendida eletronico", top_k=5, tenant_id="tenant-a")
    resultados_b = engine.buscar_contexto("garantia estendida eletronico", top_k=5, tenant_id="tenant-b")

    ids_a, ids_b = _ids(resultados_a), _ids(resultados_b)
    assert ids_a, "tenant-a deveria retornar resultados"
    assert ids_b, "tenant-b deveria retornar resultados"
    assert not (ids_a & {"b-garantia-1", "b-troca-1"}), "vazou conteúdo de tenant-b para tenant-a"
    assert not (ids_b & {"a-garantia-1", "a-troca-1"}), "vazou conteúdo de tenant-a para tenant-b"


def test_lru_despeja_tenant_menos_usado_sem_contaminar(monkeypatch, tmp_path, fake_shared):
    monkeypatch.setattr("rag.motor.TENANTS_DIR", tmp_path)
    monkeypatch.setattr("rag.indexing.TENANTS_DIR", tmp_path)
    for tenant_id, chunks in [("t1", TENANT_A_CHUNKS), ("t2", TENANT_B_CHUNKS), ("t3", TENANT_A_CHUNKS)]:
        build_tenant_index_from_chunks(tenant_id, chunks, fake_shared.embedder)

    reg = TenantMotorRegistry(max_resident=2)
    reg._shared = fake_shared

    m1 = reg.get_or_load("t1")
    m2 = reg.get_or_load("t2")
    assert list(reg._motors.keys()) == ["t1", "t2"]

    reg.get_or_load("t3")  # deve despejar t1 (LRU) para caber no limite de 2
    assert "t1" not in reg._motors
    assert set(reg._motors.keys()) == {"t2", "t3"}

    # t2 continua residente (não foi despejado) -- mesma instância, não recarregou do disco
    assert reg.get_or_load("t2") is m2

    # t1 recarrega do zero como uma NOVA instância -- e ainda assim só vê seus próprios chunks
    m1_recarregado = reg.get_or_load("t1")
    assert m1_recarregado is not m1
    resultados = m1_recarregado.buscar_contexto("garantia estendida eletronico", top_k=5)
    assert not (_ids(resultados) & {"b-garantia-1", "b-troca-1"})
