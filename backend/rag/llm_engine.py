"""Engine RAG -- retrieval (FAISS+BM25+reranker) + LLM. Porta de
outro serviço interno, simplificada: era uma de 4 implementações
de um Protocol comum; aqui é a única, sem a camada de troca de engine, sem o retriever
MultiQuery via LangChain (fallback manual já cobria isso, e tirar a dependência do
LangChain reduz superfície de porte sem perder funcionalidade real).

LLM_PROVIDER (ver core/config.py) escolhe entre OpenRouter e DeepSeek -- os dois expõem uma
API compatível com o client `openai`, então essa classe nunca teve nome de arquivo/classe
atrelado a um provider só: sempre usa settings.llm_base_url/llm_api_key/llm_model, sem branch
por provider."""

from __future__ import annotations

import concurrent.futures as _cf
import copy
import logging
import re
import time
from typing import Any

from openai import OpenAI

from core.config import get_settings
from rag.channel_rules import filter_macros_by_channel, filter_results_by_channel, normalize_text, select_target_channel
from rag.prompt_loader import montar_system_prompt

logger = logging.getLogger("rag.llm_engine")

settings = get_settings()

MAX_TOKENS = 1200
TEMPERATURE = 0.1
TOP_P = 0.85
MAX_HISTORY_TURNS = 6
GROUNDING_TOP_K = 12
MIN_RELEVANT_OVERLAP = 1
USE_MULTI_QUERY = True
MULTI_QUERY_NUM = 2
USE_SUMMARY_MEMORY = True


class LlmRagEngine:
    """Sem motor fixo (produção): cada método resolve o motor do tenant pedido via o
    TenantMotorRegistry, a cada chamada. Com motor fixo (testes): o motor fixo é usado
    sempre, tenant_id é ignorado para resolução."""

    def __init__(self, base_motor: Any = None):
        self._fixed_motor = base_motor
        self._client: OpenAI | None = None

    def _motor_para(self, tenant_id: str | None):
        if self._fixed_motor is not None:
            return self._fixed_motor
        from rag.tenant_registry import registry
        return registry.get_or_load(tenant_id)

    def carregar(self) -> None:
        if self._fixed_motor is not None:
            self._fixed_motor.carregar()
        else:
            from rag.tenant_registry import registry
            registry.carregar()
        if not settings.llm_api_key:
            raise RuntimeError(
                f"Defina {'DEEPSEEK_API_KEY' if settings.llm_provider == 'deepseek' else 'OPENROUTER_API_KEY'} "
                "para usar o assistente de IA"
            )
        self._client = OpenAI(base_url=settings.llm_base_url, api_key=settings.llm_api_key)
        logger.info(f"LlmRagEngine pronto | provider={settings.llm_provider} modelo={settings.llm_model}")

    @staticmethod
    def _historico_usuario(historico: list[dict]) -> str:
        return "\n".join(
            str(msg.get("content", ""))
            for msg in historico[-(MAX_HISTORY_TURNS * 2):]
            if msg.get("role") == "user"
        )

    @staticmethod
    def _query_de_ateramento(pergunta: str, historico: list[dict]) -> str:
        historico_usuario = LlmRagEngine._historico_usuario(historico)
        return f"{historico_usuario}\n{pergunta}".strip()

    @classmethod
    def _query_retrieval(cls, pergunta_contextual: str) -> str:
        """Remove linhas que são respostas numeradas do fluxo guiado ("1 - Sim", "2 - Não
        recusou") porque BM25 não entende negação."""
        linhas = [
            ln for ln in pergunta_contextual.splitlines()
            if ln.strip() and not re.match(r'^\d+\s*[-–]', ln.strip())
        ]
        return "\n".join(linhas).strip() or pergunta_contextual

    @staticmethod
    def _tokens_relevantes(texto: str) -> set[str]:
        stopwords = {
            "QUE", "COM", "PARA", "POR", "UMA", "UM", "DOS", "DAS", "DE", "DO", "DA",
            "NO", "NA", "NOS", "NAS", "SE", "JA", "JÁ", "MAIS", "MENOS", "CLIENTE",
            "PRODUTO", "PEDIDO", "SITE", "APP", "QUERO", "PODE", "SABER",
            "RECEBI", "RECEBEU", "FEITA", "FEITO", "PELO", "PELA", "ENTREGUE",
        }
        normalized = normalize_text(texto)
        tokens = set(re.findall(r"[A-Z0-9]{2,}", normalized))
        return {token for token in tokens if token not in stopwords}

    @staticmethod
    def _texto_resultado(result: dict) -> str:
        chunk = result.get("chunk", {})
        meta = result.get("meta", chunk.get("meta", {}))
        partes = [
            meta.get("categoria", ""),
            meta.get("titulo", ""),
            meta.get("resumo", ""),
            meta.get("orientacao_cliente", ""),
            meta.get("orientacoes_internas", ""),
            meta.get("registro_atendimento", ""),
            meta.get("titulo_atendimento", ""),
            meta.get("observacao_adicional", ""),
            " ".join(meta.get("palavras_chave", []) or []),
            " ".join(meta.get("macros", []) or []),
            meta.get("macro_principal", ""),
            chunk.get("conteudo", ""),
            chunk.get("texto", ""),
        ]
        return "\n".join(str(parte) for parte in partes if parte)

    @classmethod
    def _filtrar_por_relevancia(cls, resultados: list[dict], pergunta_contextual: str) -> list[dict]:
        tokens = cls._tokens_relevantes(pergunta_contextual)
        if not tokens:
            return resultados
        relevantes = []
        for result in resultados:
            texto = normalize_text(cls._texto_resultado(result))
            overlap = [token for token in tokens if token in texto]
            if len(overlap) >= MIN_RELEVANT_OVERLAP:
                enriquecido = copy.deepcopy(result)
                enriquecido["grounding_overlap"] = overlap
                relevantes.append(enriquecido)
        return relevantes or resultados[:1]

    @staticmethod
    def _resposta_eh_triagem(resposta: str) -> bool:
        texto = normalize_text(resposta)
        gatilhos = [
            "PRECISO SABER", "PRECISO QUE", "INFORME", "QUAL E", "QUAL É",
            "AS OPCOES SAO", "AS OPÇÕES SÃO", "COM ESSA INFORMACAO", "COM ESSA INFORMAÇÃO",
        ]
        return "?" in resposta or any(gatilho in texto for gatilho in gatilhos)

    def buscar_contexto(
        self, pergunta: str, top_k: int = 3, canal_filtro: str | None = None, tenant_id: str | None = None
    ) -> list[dict]:
        return self._motor_para(tenant_id).buscar_contexto(pergunta, top_k=top_k, canal_filtro=canal_filtro)

    def _gerar_queries_alternativas(self, pergunta: str, canal: str | None = None) -> list[str]:
        """Usa LLM para gerar reformulações da pergunta e ampliar o recall."""
        canal_ctx = f"Canal: {canal}. " if canal else ""
        prompt = (
            f"{canal_ctx}Pergunta do atendente: {pergunta}\n\n"
            f"Gere {MULTI_QUERY_NUM} reformulações diferentes da mesma pergunta para buscar "
            "em uma base de conhecimento de atendimento ao cliente. "
            f"Responda APENAS com as {MULTI_QUERY_NUM} reformulações, uma por linha, sem numeração."
        )

        def _call() -> list[str]:
            completion = self._client.chat.completions.create(
                model=settings.llm_model,
                messages=[{"role": "user", "content": prompt}],
                max_tokens=120,
                temperature=0.7,
                timeout=8,
            )
            raw = completion.choices[0].message.content or ""
            variantes = [ln.strip() for ln in raw.strip().splitlines() if ln.strip()]
            return variantes[:MULTI_QUERY_NUM]

        executor = _cf.ThreadPoolExecutor(max_workers=1)
        future = executor.submit(_call)
        try:
            variantes = future.result(timeout=8)
            return variantes
        except Exception as exc:
            logger.warning("MultiQuery geração falhou (timeout ou erro): %s", exc)
            return []
        finally:
            executor.shutdown(wait=False)

    def _buscar_multi_query(self, motor, pergunta: str, top_k: int, canal: str | None) -> list[dict]:
        """Retrieval com N queries, mesclando resultados únicos por article_id. Quando o
        canal já é conhecido, busca canal-filtrada já é precisa o suficiente e evita a
        latência da chamada LLM pra gerar variantes."""
        resultados = motor.buscar_contexto(pergunta, top_k=top_k, canal_filtro=canal)

        if canal or not USE_MULTI_QUERY or not self._client:
            return resultados

        def _id(r: dict) -> str | None:
            return (r.get("meta") or r.get("chunk", {}).get("meta", {})).get("id")

        vistos = {_id(r) for r in resultados}
        variantes = self._gerar_queries_alternativas(pergunta, canal)
        for variante in variantes:
            for r in motor.buscar_contexto(variante, top_k=top_k, canal_filtro=canal):
                rid = _id(r)
                if rid not in vistos:
                    resultados.append(r)
                    vistos.add(rid)

        return resultados

    def _resumir_historico_antigo(self, turns_antigos: list[dict]) -> str:
        """Condensa turnos antigos em 3-5 frases preservando fatos essenciais do caso."""
        if not turns_antigos or not self._client:
            return ""

        linhas = []
        for msg in turns_antigos:
            prefixo = "Atendente" if msg["role"] == "user" else "IA"
            linhas.append(f"{prefixo}: {msg['content'][:300]}")

        conversa = "\n".join(linhas)
        prompt = (
            "Você resume conversas internas de atendimento ao cliente.\n"
            "Resuma em até 5 frases os seguintes turnos. "
            "Preserve obrigatoriamente: canal/categoria identificado (se houver), "
            "problema descrito, dados já coletados, "
            "e orientações já dadas ao atendente. Seja direto e técnico.\n\n"
            f"Conversa:\n{conversa}\n\nResumo:"
        )
        try:
            completion = self._client.chat.completions.create(
                model=settings.llm_model,
                messages=[{"role": "user", "content": prompt}],
                max_tokens=220,
                temperature=0.1,
                timeout=12,
            )
            return (completion.choices[0].message.content or "").strip()
        except Exception as exc:
            logger.debug("Resumo de histórico falhou: %s", exc)
            return ""

    def _montar_mensagens(
        self,
        pergunta: str,
        contexto: str,
        historico: list,
        dados_caso: str = "",
        resumo_historico: str = "",
        assistant_name: str = "Sandrinho o Analista",
        persona_blurb: str | None = None,
    ) -> list[dict]:
        contexto_com_caso = contexto
        if dados_caso:
            contexto_com_caso = f"DADOS JÁ INFORMADOS PELO ATENDENTE:\n{dados_caso}\n\n{contexto}"
        system_content = montar_system_prompt(assistant_name, persona_blurb).replace("{contexto}", contexto_com_caso)
        messages = [{"role": "system", "content": system_content}]

        if resumo_historico:
            messages.append({"role": "system", "content": f"[RESUMO DOS TURNOS ANTERIORES]\n{resumo_historico}"})

        for msg in historico[-(MAX_HISTORY_TURNS * 2):]:
            messages.append({"role": msg["role"], "content": msg["content"]})

        messages.append({"role": "user", "content": pergunta})
        return messages

    def _chamar_llm(self, messages: list[dict]) -> tuple[str, dict]:
        assert self._client is not None
        completion = self._client.chat.completions.create(
            model=settings.llm_model,
            messages=messages,
            max_tokens=MAX_TOKENS,
            temperature=TEMPERATURE,
            top_p=TOP_P,
            timeout=30,
        )
        resposta = completion.choices[0].message.content or ""
        uso = {
            "prompt_tokens": completion.usage.prompt_tokens if completion.usage else 0,
            "completion_tokens": completion.usage.completion_tokens if completion.usage else 0,
        }
        return resposta, uso

    @staticmethod
    def _extrair_macros_resposta(texto: str) -> list:
        m = re.search(
            r'(?:⚙️\s*MACRO A APLICAR|📋\s*Macro\s+a\s+aplicar|📋\s*Macro)[:\s]+(.+?)(?:\n\n|\n⚠️|\Z)',
            texto, re.DOTALL,
        )
        if not m:
            return []
        raw = m.group(1).strip()
        return [
            p.strip().lstrip('-•·"').rstrip('"').strip()
            for p in re.split(r'[\n|;]', raw)
            if p.strip() and '::' in p
        ]

    @staticmethod
    def _extrair_macros_tratativas(texto: str) -> list:
        tratativas = []
        for match in re.finditer(r'🎯\s*TRATATIVA\s*\d+:.*?(?=🎯|\Z)', texto, re.DOTALL):
            macro_match = re.search(r'📋\s*Macro:\s*(.+?)(?:\n|$)', match.group(0))
            if macro_match:
                macro = macro_match.group(1).strip()
                if macro:
                    tratativas.append(macro)
        return tratativas[:3]

    def responder_com_estado(
        self,
        pergunta: str,
        historico: list[dict] | None = None,
        estado: dict | None = None,
        tenant_id: str | None = None,
        assistant_name: str = "Sandrinho o Analista",
        persona_blurb: str | None = None,
    ) -> dict:
        if historico is None:
            historico = []
        if estado is None:
            estado = {}

        motor = self._motor_para(tenant_id)
        t0 = time.time()

        resumo_historico = ""
        estado_atualizado = dict(estado)
        if USE_SUMMARY_MEMORY and len(historico) > MAX_HISTORY_TURNS * 2:
            resumo_historico = estado.get("historico_resumo", "")
            if not resumo_historico:
                turns_antigos = historico[: len(historico) - MAX_HISTORY_TURNS * 2]
                resumo_historico = self._resumir_historico_antigo(turns_antigos)
                if resumo_historico:
                    estado_atualizado["historico_resumo"] = resumo_historico

        pergunta_contextual = self._query_de_ateramento(pergunta, historico)

        t_retrieval = time.time()
        explicit_current_channel = None  # ver rag/channel_rules.py -- sem taxonomia fixa
        contextual_channel = None
        target_channel = explicit_current_channel or contextual_channel or estado.get("target_channel")

        retrieval_query = self._query_retrieval(pergunta_contextual)
        resultados = self._buscar_multi_query(motor, retrieval_query, top_k=GROUNDING_TOP_K, canal=target_channel)
        explicit_channel = False
        if not target_channel:
            target_channel, explicit_channel = select_target_channel(pergunta_contextual, resultados)
        resultados = filter_results_by_channel(resultados, target_channel, strict=explicit_channel)
        resultados = self._filtrar_por_relevancia(resultados, pergunta_contextual)
        resultados = resultados[:3]
        retrieval_ms = int((time.time() - t_retrieval) * 1000)

        contexto = motor._montar_contexto(resultados)

        t_llm = time.time()
        messages = self._montar_mensagens(
            pergunta, contexto, historico, pergunta_contextual, resumo_historico,
            assistant_name=assistant_name, persona_blurb=persona_blurb,
        )
        resposta, uso = self._chamar_llm(messages)
        llm_ms = int((time.time() - t_llm) * 1000)

        macros_dos_chunks = []
        for r in resultados:
            meta = r.get("meta", r.get("chunk", {}).get("meta", {}))
            if meta.get("macros"):
                macros_dos_chunks.extend(meta["macros"])
            elif meta.get("macro_principal"):
                macros_dos_chunks.append(meta["macro_principal"])
        macros = filter_macros_by_channel(macros_dos_chunks, target_channel)

        resposta_texto = re.sub(
            r'\n*(?:⚙️\s*MACRO A APLICAR|📋\s*Macro a aplicar)[^\n]*(?:\n(?!⚠️|📋|📌|💬)[^\n]*)*',
            '', resposta,
        ).strip()

        if self._resposta_eh_triagem(resposta_texto):
            macros = []

        modo = "insuficiente" if len(macros) == 0 else ("unico" if len(macros) == 1 else "multiplo")
        tempo_ms = int((time.time() - t0) * 1000)

        estado_atualizado["turnos"] = estado.get("turnos", 0) + 1
        estado_atualizado["ultimo_modo"] = modo
        if target_channel:
            estado_atualizado["target_channel"] = target_channel
        estado_atualizado["ultimo_contexto_ids"] = [
            r.get("meta", r.get("chunk", {}).get("meta", {})).get("article_id")
            or r.get("meta", r.get("chunk", {}).get("meta", {})).get("id")
            for r in resultados
        ]

        return {
            "resposta": resposta,
            "resposta_texto": resposta_texto,
            "macros_sugeridas": macros,
            "chunks_usados": [r["chunk"].get("meta", r["chunk"]) for r in resultados],
            "modo": modo,
            "tempo_ms": tempo_ms,
            "estado": estado_atualizado,
            "debug_info": {
                "provider": settings.llm_provider,
                "model": settings.llm_model,
                "retrieval_ms": retrieval_ms,
                "llm_ms": llm_ms,
                "prompt_tokens": uso["prompt_tokens"],
                "completion_tokens": uso["completion_tokens"],
                "context_chars": len(contexto),
                "target_channel": target_channel,
                "explicit_channel": explicit_channel,
                "grounding_query": pergunta_contextual,
                "grounding_articles": estado_atualizado["ultimo_contexto_ids"],
            },
        }

    def responder_stream(
        self,
        pergunta: str,
        historico: list[dict] | None = None,
        estado: dict | None = None,
        tenant_id: str | None = None,
        assistant_name: str = "Sandrinho o Analista",
        persona_blurb: str | None = None,
    ):
        if historico is None:
            historico = []
        if estado is None:
            estado = {}

        motor = self._motor_para(tenant_id)
        t0 = time.time()

        resumo_historico = ""
        if USE_SUMMARY_MEMORY and len(historico) > MAX_HISTORY_TURNS * 2:
            resumo_historico = estado.get("historico_resumo", "")
            if not resumo_historico:
                turns_antigos = historico[: len(historico) - MAX_HISTORY_TURNS * 2]
                resumo_historico = self._resumir_historico_antigo(turns_antigos)

        pergunta_contextual = self._query_de_ateramento(pergunta, historico)

        t_retrieval = time.time()
        target_channel = estado.get("target_channel")

        retrieval_query = self._query_retrieval(pergunta_contextual)
        resultados = self._buscar_multi_query(motor, retrieval_query, top_k=GROUNDING_TOP_K, canal=target_channel)
        explicit_channel = False
        if not target_channel:
            target_channel, explicit_channel = select_target_channel(pergunta_contextual, resultados)
        resultados = filter_results_by_channel(resultados, target_channel, strict=explicit_channel)
        resultados = self._filtrar_por_relevancia(resultados, pergunta_contextual)
        resultados = resultados[:3]
        retrieval_ms = int((time.time() - t_retrieval) * 1000)

        contexto = motor._montar_contexto(resultados)
        messages = self._montar_mensagens(
            pergunta, contexto, historico, pergunta_contextual, resumo_historico,
            assistant_name=assistant_name, persona_blurb=persona_blurb,
        )

        assert self._client is not None
        partes = []
        t_llm = time.time()
        stream = self._client.chat.completions.create(
            model=settings.llm_model,
            messages=messages,
            max_tokens=MAX_TOKENS,
            temperature=TEMPERATURE,
            top_p=TOP_P,
            stream=True,
            timeout=30,
        )
        for chunk in stream:
            token = chunk.choices[0].delta.content or ""
            if not token:
                continue
            partes.append(token)
            yield {"type": "token", "text": token}

        llm_ms = int((time.time() - t_llm) * 1000)
        resposta = "".join(partes).strip()

        macros_dos_chunks = []
        for r in resultados:
            meta = r.get("meta", r.get("chunk", {}).get("meta", {}))
            if meta.get("macros"):
                macros_dos_chunks.extend(meta["macros"])
            elif meta.get("macro_principal"):
                macros_dos_chunks.append(meta["macro_principal"])
        macros = filter_macros_by_channel(macros_dos_chunks, target_channel)

        resposta_texto = re.sub(
            r'\n*(?:⚙️\s*MACRO A APLICAR|📋\s*Macro a aplicar)[^\n]*(?:\n(?!⚠️|📋|📌|💬)[^\n]*)*',
            '', resposta,
        ).strip()
        if self._resposta_eh_triagem(resposta_texto):
            macros = []
        modo = "insuficiente" if len(macros) == 0 else ("unico" if len(macros) == 1 else "multiplo")

        estado_stream = dict(estado)
        estado_stream["turnos"] = estado.get("turnos", 0) + 1
        estado_stream["ultimo_modo"] = modo
        if target_channel:
            estado_stream["target_channel"] = target_channel
        if resumo_historico:
            estado_stream["historico_resumo"] = resumo_historico
        estado_stream["ultimo_contexto_ids"] = [
            r.get("meta", r.get("chunk", {}).get("meta", {})).get("article_id")
            or r.get("meta", r.get("chunk", {}).get("meta", {})).get("id")
            for r in resultados
        ]

        yield {
            "type": "final",
            "data": {
                "resposta": resposta,
                "resposta_texto": resposta_texto,
                "macros_sugeridas": macros,
                "chunks_usados": [r["chunk"].get("meta", r["chunk"]) for r in resultados],
                "modo": modo,
                "tempo_ms": int((time.time() - t0) * 1000),
                "estado": estado_stream,
                "debug_info": {
                    "provider": settings.llm_provider,
                    "model": settings.llm_model,
                    "streaming": True,
                    "retrieval_ms": retrieval_ms,
                    "llm_ms": llm_ms,
                    "context_chars": len(contexto),
                    "target_channel": target_channel,
                    "explicit_channel": explicit_channel,
                    "grounding_query": pergunta_contextual,
                },
            },
        }
