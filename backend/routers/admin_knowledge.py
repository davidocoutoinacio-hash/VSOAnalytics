"""CRUD da base de conhecimento do assistente + reindexação. Admin-only (require_tenant_admin) --
o assistente em si (routers/assistant.py) é aberto a qualquer usuário autenticado, só a
administração do conteúdo é restrita."""

from __future__ import annotations

import logging
import threading
from datetime import datetime, timezone

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from core.database import SessionLocal, get_db
from core.deps import require_tenant_admin
from models.knowledge import KnowledgeArticle
from models.user import User
from services import audit

logger = logging.getLogger("routers.admin_knowledge")

router = APIRouter(prefix="/admin/knowledge", tags=["admin-knowledge"])

# Status de reindexação em memória (por processo) -- não precisa sobreviver a um restart do
# servidor; a próxima chamada a /reindex simplesmente reconstrói de novo.
_reindex_status: dict[str, dict] = {}
_reindex_status_lock = threading.Lock()


class ArticleIn(BaseModel):
    canal: str
    categoria: str
    subcategoria: str | None = None
    titulo: str
    resumo: str | None = None
    orientacao_cliente: str | None = None
    orientacoes_internas: str | None = None
    macro_principal: str | None = None
    macros: list[str] = []
    registro_atendimento: str | None = None
    titulo_atendimento: str | None = None
    observacao_adicional: str | None = None
    palavras_chave: list[str] = []
    condicoes_necessarias: list[str] = []
    perguntas_de_triagem: list[str] = []
    status: str = "draft"


class ArticleOut(ArticleIn):
    id: str
    created_at: str
    updated_at: str


def _to_response(article: KnowledgeArticle) -> ArticleOut:
    return ArticleOut(
        id=str(article.id),
        canal=article.canal,
        categoria=article.categoria,
        subcategoria=article.subcategoria,
        titulo=article.titulo,
        resumo=article.resumo,
        orientacao_cliente=article.orientacao_cliente,
        orientacoes_internas=article.orientacoes_internas,
        macro_principal=article.macro_principal,
        macros=article.macros or [],
        registro_atendimento=article.registro_atendimento,
        titulo_atendimento=article.titulo_atendimento,
        observacao_adicional=article.observacao_adicional,
        palavras_chave=article.palavras_chave or [],
        condicoes_necessarias=article.condicoes_necessarias or [],
        perguntas_de_triagem=article.perguntas_de_triagem or [],
        status=article.status,
        created_at=article.created_at.isoformat(),
        updated_at=article.updated_at.isoformat(),
    )


def _get_owned_article(db: Session, user: User, article_id: str) -> KnowledgeArticle:
    article = db.get(KnowledgeArticle, article_id)
    if article is None or article.deleted_at is not None or article.tenant_id != user.tenant_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Artigo não encontrado")
    return article


@router.get("", response_model=list[ArticleOut])
def list_articles(user: User = Depends(require_tenant_admin), db: Session = Depends(get_db)) -> list[ArticleOut]:
    articles = db.scalars(
        select(KnowledgeArticle)
        .where(KnowledgeArticle.tenant_id == user.tenant_id, KnowledgeArticle.deleted_at.is_(None))
        .order_by(KnowledgeArticle.canal, KnowledgeArticle.categoria, KnowledgeArticle.titulo)
    ).all()
    return [_to_response(a) for a in articles]


@router.post("", response_model=ArticleOut, status_code=status.HTTP_201_CREATED)
def create_article(
    body: ArticleIn, user: User = Depends(require_tenant_admin), db: Session = Depends(get_db)
) -> ArticleOut:
    article = KnowledgeArticle(tenant_id=user.tenant_id, created_by_user_id=user.id, **body.model_dump())
    db.add(article)
    db.commit()
    db.refresh(article)
    audit.log(db, user.tenant_id, user.id, "knowledge_article.create", {"article_id": str(article.id), "titulo": article.titulo})
    return _to_response(article)


@router.get("/{article_id}", response_model=ArticleOut)
def get_article(
    article_id: str, user: User = Depends(require_tenant_admin), db: Session = Depends(get_db)
) -> ArticleOut:
    return _to_response(_get_owned_article(db, user, article_id))


@router.patch("/{article_id}", response_model=ArticleOut)
def update_article(
    article_id: str, body: ArticleIn, user: User = Depends(require_tenant_admin), db: Session = Depends(get_db)
) -> ArticleOut:
    article = _get_owned_article(db, user, article_id)
    for field, value in body.model_dump().items():
        setattr(article, field, value)
    db.commit()
    db.refresh(article)
    audit.log(db, user.tenant_id, user.id, "knowledge_article.update", {"article_id": str(article.id)})
    return _to_response(article)


@router.delete("/{article_id}")
def delete_article(
    article_id: str, user: User = Depends(require_tenant_admin), db: Session = Depends(get_db)
) -> dict:
    article = _get_owned_article(db, user, article_id)
    article.deleted_at = datetime.now(timezone.utc)
    db.commit()
    audit.log(db, user.tenant_id, user.id, "knowledge_article.delete", {"article_id": str(article.id)})
    return {"status": "deleted"}


def _run_reindex(tenant_id: str) -> None:
    from rag.indexing import reindex_tenant

    with _reindex_status_lock:
        _reindex_status[tenant_id] = {"status": "running", "started_at": datetime.now(timezone.utc).isoformat()}

    db = SessionLocal()
    try:
        total_chunks = reindex_tenant(db, tenant_id)
        with _reindex_status_lock:
            _reindex_status[tenant_id] = {
                "status": "success",
                "finished_at": datetime.now(timezone.utc).isoformat(),
                "chunks_indexed": total_chunks,
            }
        logger.info("Reindex concluído para tenant '%s': %s chunks", tenant_id, total_chunks)
    except Exception as exc:
        with _reindex_status_lock:
            _reindex_status[tenant_id] = {
                "status": "error",
                "finished_at": datetime.now(timezone.utc).isoformat(),
                "error": str(exc),
            }
        logger.exception("Reindex falhou para tenant '%s'", tenant_id)
    finally:
        db.close()


@router.post("/reindex")
def reindex(
    background_tasks: BackgroundTasks, user: User = Depends(require_tenant_admin)
) -> dict:
    """Dispara a reconstrução do índice em background -- consulte /reindex/status pra acompanhar."""
    tenant_id = str(user.tenant_id)
    background_tasks.add_task(_run_reindex, tenant_id)
    return {"status": "started", "tenant_id": tenant_id}


@router.get("/reindex/status")
def reindex_status(user: User = Depends(require_tenant_admin)) -> dict:
    with _reindex_status_lock:
        return _reindex_status.get(str(user.tenant_id), {"status": "idle"})
