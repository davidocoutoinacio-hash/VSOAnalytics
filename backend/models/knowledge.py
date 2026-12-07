import uuid
from datetime import datetime

from sqlalchemy import ForeignKey
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.dialects.postgresql import UUID as PGUUID
from sqlalchemy.orm import Mapped, mapped_column
from sqlalchemy.sql import func

from core.database import Base, TenantScopedMixin


class KnowledgeArticle(Base, TenantScopedMixin):
    """Um item da base de conhecimento do assistente de IA. `canal`/`categoria` são texto livre --
    cada tenant define o próprio vocabulário, não existe taxonomia fixa (ver backend/rag/)."""

    __tablename__ = "knowledge_articles"

    id: Mapped[uuid.UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    canal: Mapped[str]
    categoria: Mapped[str]
    subcategoria: Mapped[str | None]
    titulo: Mapped[str]
    resumo: Mapped[str | None]
    orientacao_cliente: Mapped[str | None]
    orientacoes_internas: Mapped[str | None]
    macro_principal: Mapped[str | None]
    macros: Mapped[list[str]] = mapped_column(JSONB, default=list)
    registro_atendimento: Mapped[str | None]
    titulo_atendimento: Mapped[str | None]
    observacao_adicional: Mapped[str | None]
    palavras_chave: Mapped[list[str]] = mapped_column(JSONB, default=list)
    condicoes_necessarias: Mapped[list[str]] = mapped_column(JSONB, default=list)
    perguntas_de_triagem: Mapped[list[str]] = mapped_column(JSONB, default=list)
    status: Mapped[str] = mapped_column(default="draft")  # draft | published
    created_by_user_id: Mapped[uuid.UUID | None] = mapped_column(PGUUID(as_uuid=True), ForeignKey("users.id"))
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(server_default=func.now(), onupdate=func.now())
    deleted_at: Mapped[datetime | None]
