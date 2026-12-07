"""Rotas do Assistente de IA -- feature deliberadamente separada de routers/chat.py (mensageria
1:1 funcionário-gestor). Todo mundo autenticado pode usar (não é admin-only); tenant vem do JWT,
sem chave de API separada."""

from __future__ import annotations

import json
import logging
import threading
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from core.database import SessionLocal, get_db
from core.deps import get_current_user
from core.rate_limit import check_rate_limit
from models.assistant import AssistantMessage, AssistantSession
from models.knowledge import KnowledgeArticle
from models.tenant import Tenant
from models.user import User
from rag.llm_engine import LlmRagEngine
from services.article_search import pick_relevant_snippet, search_articles

logger = logging.getLogger("routers.assistant")

router = APIRouter(prefix="/assistant", tags=["assistant"])

_engine: LlmRagEngine | None = None
_engine_lock = threading.Lock()


def _get_engine() -> LlmRagEngine:
    global _engine
    if _engine is None:
        with _engine_lock:
            if _engine is None:
                loaded = LlmRagEngine()
                loaded.carregar()
                _engine = loaded
    return _engine


def _get_engine_or_503() -> LlmRagEngine:
    """`_get_engine()` propaga RuntimeError se a chave do provider ativo (LLM_PROVIDER, ver
    core/config.py) não estiver configurada -- sem isso o cliente veria essa exceção crua
    como um 500 genérico do FastAPI."""
    try:
        return _get_engine()
    except RuntimeError as exc:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, str(exc)) from exc


class SessionResponse(BaseModel):
    id: str
    title: str
    created_at: str
    updated_at: str


class MessageResponse(BaseModel):
    id: str
    sender_type: str
    content: str
    macros: list[str]
    rating: str | None
    created_at: str


class FeedbackRequest(BaseModel):
    rating: Literal["positive", "negative"]


class BrandingResponse(BaseModel):
    assistant_name: str
    persona_blurb: str | None
    logo_url: str | None
    primary_color: str
    accent_color: str


class ArticleSearchResult(BaseModel):
    id: str
    titulo: str
    resumo: str
    excerpt: str
    content: str
    canal: str
    categoria: str
    subcategoria: str | None
    macro_principal: str | None
    macros: list[str]
    palavras_chave: list[str]
    score: float


class ArticleFacetValue(BaseModel):
    value: str
    count: int


class ArticleFacets(BaseModel):
    canais: list[ArticleFacetValue]
    categorias: list[ArticleFacetValue]
    subcategorias: list[ArticleFacetValue]


class ArticleSearchResponse(BaseModel):
    query: str
    total_indexed: int
    total_filtered: int
    facets: ArticleFacets
    results: list[ArticleSearchResult]


class ArticleAskRequest(BaseModel):
    question: str


class ArticleAskResponse(BaseModel):
    answer: str
    macros: list[str]


class SessionUpdateRequest(BaseModel):
    title: str


class ChatRequest(BaseModel):
    mensagem: str
    session_id: str | None = None


class ChatResponse(BaseModel):
    session_id: str
    message_id: str
    resposta: str
    resposta_texto: str
    macros_sugeridas: list[str]
    modo: str
    tempo_ms: int


def _session_to_response(session: AssistantSession) -> SessionResponse:
    return SessionResponse(
        id=str(session.id),
        title=session.title,
        created_at=session.created_at.isoformat(),
        updated_at=session.updated_at.isoformat(),
    )


def _message_to_response(message: AssistantMessage) -> MessageResponse:
    return MessageResponse(
        id=str(message.id),
        sender_type=message.sender_type,
        content=message.content,
        macros=message.macros or [],
        rating=message.rating,
        created_at=message.created_at.isoformat(),
    )


def _get_owned_message(db: Session, user: User, message_id: str) -> AssistantMessage:
    message = db.get(AssistantMessage, message_id)
    if message is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Mensagem não encontrada")
    session = db.get(AssistantSession, message.session_id)
    if session is None or session.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Mensagem não encontrada")
    return message


def _get_owned_session(db: Session, user: User, session_id: str) -> AssistantSession:
    session = db.get(AssistantSession, session_id)
    if session is None or session.deleted_at is not None or session.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Conversa não encontrada")
    return session


def _historico_para_motor(db: Session, session_id) -> list[dict]:
    messages = db.scalars(
        select(AssistantMessage)
        .where(AssistantMessage.session_id == session_id)
        .order_by(AssistantMessage.created_at)
    ).all()
    role_by_sender = {"user": "user", "ai": "assistant"}
    return [{"role": role_by_sender[m.sender_type], "content": m.content} for m in messages]


def _get_or_create_session(db: Session, user: User, session_id: str | None) -> AssistantSession:
    if session_id:
        return _get_owned_session(db, user, session_id)
    session = AssistantSession(tenant_id=user.tenant_id, user_id=user.id)
    db.add(session)
    db.commit()
    db.refresh(session)
    return session


@router.get("/sessions", response_model=list[SessionResponse])
def list_sessions(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> list[SessionResponse]:
    sessions = db.scalars(
        select(AssistantSession)
        .where(AssistantSession.user_id == user.id, AssistantSession.deleted_at.is_(None))
        .order_by(AssistantSession.updated_at.desc())
    ).all()
    return [_session_to_response(s) for s in sessions]


@router.post("/sessions", response_model=SessionResponse)
def create_session(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> SessionResponse:
    session = AssistantSession(tenant_id=user.tenant_id, user_id=user.id)
    db.add(session)
    db.commit()
    db.refresh(session)
    return _session_to_response(session)


@router.patch("/sessions/{session_id}", response_model=SessionResponse)
def rename_session(
    session_id: str,
    body: SessionUpdateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SessionResponse:
    session = _get_owned_session(db, user, session_id)
    session.title = body.title
    db.commit()
    db.refresh(session)
    return _session_to_response(session)


@router.delete("/sessions/{session_id}")
def delete_session(session_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> dict:
    from sqlalchemy.sql import func as sql_func

    session = _get_owned_session(db, user, session_id)
    session.deleted_at = sql_func.now()
    db.commit()
    return {"status": "deleted"}


@router.get("/branding", response_model=BrandingResponse)
def branding(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> BrandingResponse:
    """Marca do próprio tenant, aberta a qualquer usuário autenticado -- diferente de
    GET /tenants/me (require_tenant_admin). O frontend do assistente precisa disso pra qualquer
    funcionário, não só admin."""
    tenant = db.get(Tenant, user.tenant_id)
    return BrandingResponse(
        assistant_name=tenant.assistant_name,
        persona_blurb=tenant.persona_blurb,
        logo_url=tenant.logo_url,
        primary_color=tenant.primary_color,
        accent_color=tenant.accent_color,
    )


@router.patch("/messages/{message_id}/feedback", response_model=MessageResponse)
def rate_message(
    message_id: str, body: FeedbackRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> MessageResponse:
    message = _get_owned_message(db, user, message_id)
    message.rating = body.rating
    db.commit()
    db.refresh(message)
    return _message_to_response(message)


@router.delete("/messages/{message_id}")
def delete_message(message_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> dict:
    message = _get_owned_message(db, user, message_id)
    db.delete(message)
    db.commit()
    return {"status": "deleted"}


@router.get("/sessions/{session_id}/messages", response_model=list[MessageResponse])
def list_messages(
    session_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> list[MessageResponse]:
    _get_owned_session(db, user, session_id)
    messages = db.scalars(
        select(AssistantMessage).where(AssistantMessage.session_id == session_id).order_by(AssistantMessage.created_at)
    ).all()
    return [_message_to_response(m) for m in messages]


def _titulo_da_primeira_mensagem(mensagem: str) -> str:
    texto = mensagem.strip().splitlines()[0] if mensagem.strip() else "Nova conversa"
    return texto[:60] or "Nova conversa"


def _registrar_troca(
    db: Session, session: AssistantSession, mensagem: str, resultado: dict
) -> str:
    """Retorna o id da mensagem da IA -- o frontend precisa dele pra poder mandar feedback
    (like/dislike) sem esperar um reload da sessão."""
    db.add(AssistantMessage(
        tenant_id=session.tenant_id, session_id=session.id, sender_type="user", content=mensagem,
    ))
    ai_message = AssistantMessage(
        tenant_id=session.tenant_id, session_id=session.id, sender_type="ai",
        content=resultado["resposta_texto"], macros=resultado["macros_sugeridas"],
    )
    db.add(ai_message)
    if session.title == "Nova conversa":
        session.title = _titulo_da_primeira_mensagem(mensagem)
    session.rag_state = resultado.get("estado", {})
    db.commit()
    db.refresh(ai_message)
    return str(ai_message.id)


@router.post("/chat", response_model=ChatResponse)
def chat(body: ChatRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> ChatResponse:
    if not check_rate_limit(f"assistant_chat:{user.id}", limit=20, window_seconds=60):
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, "Limite de requisições excedido")

    tenant = db.get(Tenant, user.tenant_id)
    session = _get_or_create_session(db, user, body.session_id)
    historico = _historico_para_motor(db, session.id)

    engine = _get_engine_or_503()
    try:
        resultado = engine.responder_com_estado(
            body.mensagem, historico, session.rag_state or {},
            tenant_id=str(user.tenant_id),
            assistant_name=tenant.assistant_name,
            persona_blurb=tenant.persona_blurb,
        )
    except FileNotFoundError as exc:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, str(exc)) from exc
    except Exception:
        logger.exception("Erro ao processar pergunta do assistente")
        raise HTTPException(status.HTTP_500_INTERNAL_SERVER_ERROR, "Erro ao processar pergunta")

    message_id = _registrar_troca(db, session, body.mensagem, resultado)

    return ChatResponse(
        session_id=str(session.id),
        message_id=message_id,
        resposta=resultado["resposta"],
        resposta_texto=resultado["resposta_texto"],
        macros_sugeridas=resultado["macros_sugeridas"],
        modo=resultado["modo"],
        tempo_ms=resultado["tempo_ms"],
    )


def _sse(event: str, data: dict) -> str:
    return f"event: {event}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"


@router.post("/chat/stream")
def chat_stream(body: ChatRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if not check_rate_limit(f"assistant_chat:{user.id}", limit=20, window_seconds=60):
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, "Limite de requisições excedido")

    tenant = db.get(Tenant, user.tenant_id)
    session = _get_or_create_session(db, user, body.session_id)
    historico = _historico_para_motor(db, session.id)
    engine = _get_engine_or_503()

    # O generator roda DEPOIS que esta função já retornou (StreamingResponse não espera ele
    # terminar pra fechar as dependências) -- nesse ponto a sessão de core.database.get_db já
    # pode ter sido fechada pelo FastAPI, e qualquer commit no meio do caminho (ex: criar uma
    # sessão nova) expira os atributos já carregados nos objetos ORM. Por isso só valores
    # simples (não os objetos User/Tenant/AssistantSession em si) cruzam essa fronteira, e a
    # persistência final abre sua própria sessão nova em vez de reusar `db`.
    tenant_id = str(user.tenant_id)
    assistant_name = tenant.assistant_name
    persona_blurb = tenant.persona_blurb
    session_id = str(session.id)
    rag_state = session.rag_state or {}
    mensagem = body.mensagem

    def event_generator():
        try:
            yield _sse("meta", {"session_id": session_id})
            resultado_final = None
            for event in engine.responder_stream(
                mensagem, historico, rag_state,
                tenant_id=tenant_id,
                assistant_name=assistant_name,
                persona_blurb=persona_blurb,
            ):
                if event["type"] == "token":
                    yield _sse("token", {"text": event["text"]})
                elif event["type"] == "final":
                    resultado_final = event["data"]
            if resultado_final is not None:
                fresh_db = SessionLocal()
                try:
                    fresh_session = fresh_db.get(AssistantSession, session_id)
                    message_id = _registrar_troca(fresh_db, fresh_session, mensagem, resultado_final)
                finally:
                    fresh_db.close()
                resultado_final["session_id"] = session_id
                resultado_final["message_id"] = message_id
                yield _sse("final", resultado_final)
        except Exception:
            logger.exception("Erro no streaming do assistente")
            yield _sse("error", {"detail": "Erro ao processar pergunta"})

    return StreamingResponse(event_generator(), media_type="text/event-stream")


@router.get("/articles/search", response_model=ArticleSearchResponse)
def articles_search(
    q: str = "",
    canal: str | None = None,
    categoria: str | None = None,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ArticleSearchResponse:
    """Busca de navegação sobre os artigos publicados do próprio tenant -- não usa o índice
    FAISS/BM25, é filtro/scoring simples (ver services/article_search.py)."""
    result = search_articles(db, user.tenant_id, q, canal, categoria)
    return ArticleSearchResponse(**result)


@router.post("/articles/{article_id}/ask", response_model=ArticleAskResponse)
def articles_ask(
    article_id: str, body: ArticleAskRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> ArticleAskResponse:
    article = db.scalar(
        select(KnowledgeArticle).where(
            KnowledgeArticle.id == article_id,
            KnowledgeArticle.tenant_id == user.tenant_id,
            KnowledgeArticle.status == "published",
            KnowledgeArticle.deleted_at.is_(None),
        )
    )
    if article is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Artigo não encontrado")

    tenant = db.get(Tenant, user.tenant_id)
    snippet = pick_relevant_snippet(article, body.question)
    compact_prompt = (
        f"Trecho do artigo \"{article.titulo}\":\n{snippet}\n\nPergunta do atendente: {body.question}"
    )

    engine = _get_engine_or_503()
    try:
        resultado = engine.responder_com_estado(
            compact_prompt, [], {},
            tenant_id=str(user.tenant_id),
            assistant_name=tenant.assistant_name,
            persona_blurb=tenant.persona_blurb,
        )
    except FileNotFoundError as exc:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, str(exc)) from exc
    except Exception:
        logger.exception("Erro ao responder pergunta sobre artigo")
        raise HTTPException(status.HTTP_500_INTERNAL_SERVER_ERROR, "Erro ao processar pergunta")

    return ArticleAskResponse(answer=resultado["resposta_texto"], macros=resultado["macros_sugeridas"])
