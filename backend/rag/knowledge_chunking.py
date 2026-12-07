"""Chunking/tokenização reaproveitados de outro serviço interno -- só a parte
genérica (monta texto semântico, divide em chunks por seção, tokeniza pro BM25). Nada
aqui lê arquivo: os artigos sempre vêm do Postgres (models.knowledge.KnowledgeArticle)."""

from __future__ import annotations

import re


def tokenizar_bm25(texto: str) -> list[str]:
    texto = texto.lower()
    tokens = re.findall(r"\b[a-záéíóúâêôãõç0-9]+\b", texto)
    return [token for token in tokens if len(token) > 2]


def artigo_para_texto_semantico(item: dict) -> str:
    """Monta o texto usado por embeddings e BM25 a partir de um artigo/chunk."""
    partes = []
    campos = [
        ("canal", "Canal"),
        ("categoria", "Categoria"),
        ("titulo", "Assunto"),
        ("resumo", "Resumo"),
        ("orientacao_cliente", "Orientacoes ao cliente"),
        ("orientacoes_internas", "Orientacoes internas"),
        ("registro_atendimento", "Registro do atendimento"),
        ("titulo_atendimento", "Titulo do atendimento"),
        ("observacao_adicional", "Observacao adicional"),
        ("condicoes_necessarias", "Condicoes necessarias"),
        ("perguntas_de_triagem", "Perguntas de triagem"),
        ("palavras_chave", "Palavras-chave"),
        ("macro_principal", "Macro principal"),
        ("macros", "Macros"),
    ]
    for campo, label in campos:
        valor = item.get(campo)
        if not valor:
            continue
        if isinstance(valor, list):
            valor = " | ".join(str(v) for v in valor if v)
        partes.append(f"{label}: {valor}")

    conteudo = item.get("conteudo")
    if conteudo:
        partes.append(f"Conteudo: {conteudo}")

    return "\n".join(partes)


def _semantic_chunks_from_article(article: dict) -> list[dict]:
    """Divide um artigo em chunks por secoes logicas, preservando metadata."""
    meta = article["meta"]
    article_id = meta["id"]
    sections = [
        ("resumo", "Resumo", meta.get("resumo", "")),
        ("orientacao_cliente", "Orientacao ao cliente", meta.get("orientacao_cliente", "")),
        ("orientacoes_internas", "Orientacoes internas", meta.get("orientacoes_internas", "")),
        ("registro_atendimento", "Registro do atendimento", meta.get("registro_atendimento", "")),
        ("titulo_atendimento", "Titulo do atendimento", meta.get("titulo_atendimento", "")),
        ("observacao_adicional", "Observacao adicional", meta.get("observacao_adicional", "")),
        (
            "triagem_macros",
            "Triagem e macros",
            "\n".join(
                [
                    "Condicoes necessarias: " + " | ".join(meta.get("condicoes_necessarias", [])),
                    "Perguntas de triagem: " + " | ".join(meta.get("perguntas_de_triagem", [])),
                    "Macro principal: " + str(meta.get("macro_principal", "")),
                    "Macros: " + " | ".join(meta.get("macros", [])),
                ]
            ),
        ),
    ]

    chunks = []
    for index, (section_key, section_title, section_text) in enumerate(sections, 1):
        section_text = (section_text or "").strip()
        if not section_text:
            continue

        chunk_meta = dict(meta)
        chunk_meta.update(
            {
                "article_id": article_id,
                "parent_id": article_id,
                "chunk_id": f"{article_id}::{section_key}",
                "chunk_type": "semantic_section",
                "section": section_key,
                "section_title": section_title,
                "section_index": index,
                "article_title": meta.get("titulo", ""),
            }
        )
        chunk = {
            "id": chunk_meta["chunk_id"],
            "conteudo": section_text,
            "meta": chunk_meta,
        }
        chunk["texto"] = artigo_para_texto_semantico(
            {
                **chunk_meta,
                "titulo": f"{meta.get('titulo', '')} - {section_title}",
                "conteudo": section_text,
            }
        )
        chunks.append(chunk)

    if not chunks:
        return [article]
    return chunks


def normalizar_chunks(chunks: list[dict]) -> list[dict]:
    """Normalização defensiva de chunks lidos do pickle -- garante chaves mínimas presentes."""
    normalizados = []
    for chunk in chunks:
        meta = dict(chunk.get("meta", {}))
        meta.setdefault("macros", [])
        meta.setdefault("palavras_chave", [])
        meta.setdefault("condicoes_necessarias", [])
        meta.setdefault("perguntas_de_triagem", [])
        normalizados.append({**chunk, "meta": meta})
    return normalizados
