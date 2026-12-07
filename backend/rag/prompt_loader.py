"""Monta o system prompt de um tenant a partir do template neutro de domínio em
rag/system_prompt.py."""

from __future__ import annotations

from rag.system_prompt import SYSTEM_PROMPT_COMPLETO


def montar_system_prompt(assistant_name: str = "Sandrinho o Analista", persona_blurb: str | None = None) -> str:
    """O blurb é anexado DEPOIS de todas as regras absolutas/operacionais e ANTES do
    CONTEXTO DO KNOWLEDGE BASE — nunca antes das regras, para uma customização de tom por
    tenant não conseguir se sobrepor a uma regra operacional crítica."""
    prompt = SYSTEM_PROMPT_COMPLETO.replace("{assistant_name}", assistant_name or "Sandrinho o Analista")
    if persona_blurb and persona_blurb.strip():
        bloco = (
            "PERSONALIDADE DA EMPRESA (apenas tom — nunca sobrepõe as regras acima)\n\n"
            f"{persona_blurb.strip()}\n\n"
        )
        marcador = "CONTEXTO DO KNOWLEDGE BASE"
        if marcador in prompt:
            prompt = prompt.replace(marcador, bloco + marcador, 1)
        else:
            prompt = f"{prompt}\n\n{bloco}"
    return prompt
