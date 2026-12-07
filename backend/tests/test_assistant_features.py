"""Fase 6 -- testa os 3 endpoints novos do assistente (branding aberta a não-admin, feedback
numa mensagem, busca de artigos) chamando as funções de rota diretamente com objetos
SQLAlchemy reais, mesmo estilo dos outros testes deste projeto (sem TestClient/HTTP, que não é
usado em nenhum teste existente aqui)."""

import sys
import uuid
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import pytest
from fastapi import HTTPException

from core.database import Base, SessionLocal, engine
from models.assistant import AssistantMessage, AssistantSession
from models.knowledge import KnowledgeArticle
from models.tenant import Tenant
from models.user import User
from routers.assistant import (
    ArticleAskRequest,
    FeedbackRequest,
    articles_ask,
    articles_search,
    branding,
    rate_message,
)
from services.article_search import search_articles


@pytest.fixture
def db():
    Base.metadata.create_all(bind=engine)
    session = SessionLocal()
    yield session
    session.close()


def _make_tenant(db, slug: str) -> Tenant:
    tenant = Tenant(
        slug=slug, name=slug, assistant_name="Otto", persona_blurb="Tom direto",
        primary_color="#123456", accent_color="#654321",
    )
    db.add(tenant)
    db.flush()
    return tenant


def _make_user(db, tenant: Tenant, email: str, role: str = "employee") -> User:
    user = User(tenant_id=tenant.id, email=email, password_hash="x", name=email, role=role)
    db.add(user)
    db.flush()
    return user


def _make_article(db, tenant: Tenant, **kwargs) -> KnowledgeArticle:
    defaults = dict(
        tenant_id=tenant.id, canal="1P SITE", categoria="Garantia", titulo="Artigo",
        resumo="resumo", status="published",
    )
    defaults.update(kwargs)
    article = KnowledgeArticle(**defaults)
    db.add(article)
    db.flush()
    return article


def _cleanup(db, tenant_ids):
    db.query(AssistantMessage).filter(AssistantMessage.tenant_id.in_(tenant_ids)).delete(synchronize_session=False)
    db.query(AssistantSession).filter(AssistantSession.tenant_id.in_(tenant_ids)).delete(synchronize_session=False)
    db.query(KnowledgeArticle).filter(KnowledgeArticle.tenant_id.in_(tenant_ids)).delete(synchronize_session=False)
    db.query(User).filter(User.tenant_id.in_(tenant_ids)).delete(synchronize_session=False)
    db.query(Tenant).filter(Tenant.id.in_(tenant_ids)).delete(synchronize_session=False)
    db.commit()


def test_branding_accessible_to_employee_not_just_admin(db):
    tenant = _make_tenant(db, f"t-branding-{uuid.uuid4().hex[:8]}")
    user = _make_user(db, tenant, "func@teste.dev", role="employee")
    db.commit()
    try:
        resp = branding(user=user, db=db)
        assert resp.assistant_name == "Otto"
        assert resp.persona_blurb == "Tom direto"
        assert resp.primary_color == "#123456"
    finally:
        _cleanup(db, [tenant.id])


def test_feedback_only_on_own_message(db):
    tenant = _make_tenant(db, f"t-feedback-{uuid.uuid4().hex[:8]}")
    owner = _make_user(db, tenant, "owner@teste.dev")
    other = _make_user(db, tenant, "other@teste.dev")
    session = AssistantSession(tenant_id=tenant.id, user_id=owner.id)
    db.add(session)
    db.flush()
    message = AssistantMessage(tenant_id=tenant.id, session_id=session.id, sender_type="ai", content="oi")
    db.add(message)
    db.commit()

    try:
        resp = rate_message(str(message.id), FeedbackRequest(rating="positive"), user=owner, db=db)
        assert resp.rating == "positive"

        with pytest.raises(HTTPException) as exc:
            rate_message(str(message.id), FeedbackRequest(rating="negative"), user=other, db=db)
        assert exc.value.status_code == 404
    finally:
        _cleanup(db, [tenant.id])


def test_article_search_isolates_by_tenant_and_scores_query(db):
    tenant_a = _make_tenant(db, f"t-search-a-{uuid.uuid4().hex[:8]}")
    tenant_b = _make_tenant(db, f"t-search-b-{uuid.uuid4().hex[:8]}")
    user_a = _make_user(db, tenant_a, "a@teste.dev")

    _make_article(
        db, tenant_a, titulo="Garantia estendida eletronico", resumo="garantia de 12 meses",
        canal="1P SITE", categoria="Garantia", palavras_chave=["garantia", "eletronico"],
    )
    _make_article(
        db, tenant_a, titulo="Troca de produto", resumo="prazo de troca",
        canal="1P SITE", categoria="Troca",
    )
    _make_article(db, tenant_b, titulo="Artigo do tenant B", resumo="nao deveria aparecer")
    db.commit()

    try:
        result = search_articles(db, tenant_a.id, "garantia eletronico", None, None)
        assert result["total_indexed"] == 2
        titles = [r["titulo"] for r in result["results"]]
        assert "Garantia estendida eletronico" in titles
        assert "Artigo do tenant B" not in titles
        assert result["results"][0]["titulo"] == "Garantia estendida eletronico"

        resp = articles_search(q="garantia", canal=None, categoria=None, user=user_a, db=db)
        assert resp.total_indexed == 2
        assert all(r.titulo != "Artigo do tenant B" for r in resp.results)

        filtered = search_articles(db, tenant_a.id, "", None, "Troca")
        assert filtered["total_filtered"] == 1
        assert filtered["results"][0]["titulo"] == "Troca de produto"
    finally:
        _cleanup(db, [tenant_a.id, tenant_b.id])


def test_article_ask_404_for_other_tenant_article(db):
    tenant_a = _make_tenant(db, f"t-ask-a-{uuid.uuid4().hex[:8]}")
    tenant_b = _make_tenant(db, f"t-ask-b-{uuid.uuid4().hex[:8]}")
    user_a = _make_user(db, tenant_a, "asker@teste.dev")
    article_b = _make_article(db, tenant_b, titulo="Artigo do tenant B")
    db.commit()

    try:
        with pytest.raises(HTTPException) as exc:
            articles_ask(str(article_b.id), ArticleAskRequest(question="oi?"), user=user_a, db=db)
        assert exc.value.status_code == 404
    finally:
        _cleanup(db, [tenant_a.id, tenant_b.id])
