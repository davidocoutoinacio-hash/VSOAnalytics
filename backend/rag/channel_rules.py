"""Regras deterministicas de canal para artigos e macros.

Sem taxonomia fixa: "canal" é um campo de texto livre que cada tenant define nos
próprios artigos (ver models/knowledge.py::KnowledgeArticle.canal) — aqui só
normalizamos pra comparar por igualdade, nunca classificamos texto livre num enum
embutido no código.
"""

from __future__ import annotations

import re
import unicodedata
from collections import Counter


def normalize_text(value: str | None) -> str:
    if not value:
        return ""
    value = unicodedata.normalize("NFKD", value)
    value = "".join(ch for ch in value if not unicodedata.combining(ch))
    value = re.sub(r"\s+", " ", value)
    return value.strip().upper()


def canonical_channel(value: str | None) -> str | None:
    """Normaliza um valor de canal pra comparação (trim + maiúsculas + sem acento).
    Não classifica nem mapeia pra nenhuma lista fixa — o valor de canal é sempre o que o
    próprio tenant usa em seus artigos."""
    text = normalize_text(value)
    return text or None


def channel_from_query(query: str) -> str | None:
    """Sem taxonomia fixa, não há como distinguir com confiança "o atendente respondeu o
    nome do canal" de "o atendente digitou uma palavra curta qualquer" — tentar adivinhar
    por tamanho de texto gera falsos positivos (ex: uma pergunta de 1 palavra vira "canal").
    Por isso não classifica: quem detecta o canal de fato é select_target_channel, a partir
    do canal predominante nos próprios resultados recuperados."""
    return None


def channel_from_result(result: dict) -> str | None:
    meta = result.get("meta", result.get("chunk", {}).get("meta", {}))
    return canonical_channel(meta.get("canal"))


def dominant_channel_from_results(results: list[dict]) -> str | None:
    channels = [channel_from_result(result) for result in results]
    channels = [channel for channel in channels if channel]
    if not channels:
        return None
    return Counter(channels).most_common(1)[0][0]


def select_target_channel(query: str, results: list[dict]) -> tuple[str | None, bool]:
    explicit = channel_from_query(query)
    if explicit:
        return explicit, True
    return dominant_channel_from_results(results), False


def filter_results_by_channel(results: list[dict], channel: str | None, strict: bool = False) -> list[dict]:
    if not channel:
        return results
    filtered = [result for result in results if channel_from_result(result) == channel]
    if strict:
        return filtered
    return filtered or results


def macro_matches_channel(macro: str, channel: str | None) -> bool:
    """Sem formato de macro fixo (ex: CANAL::Categoria::Acao não é obrigatório) —
    considera que a macro é do canal se o nome do canal aparecer no texto da macro."""
    if not channel:
        return True
    return normalize_text(channel) in normalize_text(macro)


def filter_macros_by_channel(macros: list[str], channel: str | None) -> list[str]:
    output = []
    for macro in macros:
        macro = str(macro).strip().strip('"')
        if macro and macro_matches_channel(macro, channel) and macro not in output:
            output.append(macro)
    return output
