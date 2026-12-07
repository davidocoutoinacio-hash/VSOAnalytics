import uuid
from datetime import datetime

from sqlalchemy import ForeignKey
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.dialects.postgresql import UUID as PGUUID
from sqlalchemy.orm import Mapped, mapped_column
from sqlalchemy.sql import func

from core.database import Base, TenantScopedMixin


class AssistantSession(Base, TenantScopedMixin):
    """Uma conversa do usuário com o assistente de IA. Tabelas/rota deliberadamente separadas da
    feature "Chat" (mensageria 1:1 funcionário-gestor, ver models/chat.py) -- são coisas diferentes."""

    __tablename__ = "assistant_sessions"

    id: Mapped[uuid.UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(PGUUID(as_uuid=True), ForeignKey("users.id"))
    title: Mapped[str] = mapped_column(default="Nova conversa")
    # Estado conversacional do motor RAG (target_channel/turnos/historico_resumo/etc, ver
    # rag/llm_engine.py::responder_com_estado) -- persistido pra sobreviver entre requisições.
    rag_state: Mapped[dict] = mapped_column(JSONB, default=dict)
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(server_default=func.now(), onupdate=func.now())
    deleted_at: Mapped[datetime | None]


class AssistantMessage(Base, TenantScopedMixin):
    __tablename__ = "assistant_messages"

    id: Mapped[uuid.UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    session_id: Mapped[uuid.UUID] = mapped_column(PGUUID(as_uuid=True), ForeignKey("assistant_sessions.id"))
    sender_type: Mapped[str]  # user | ai
    content: Mapped[str]
    macros: Mapped[list[str]] = mapped_column(JSONB, default=list)
    rating: Mapped[str | None]  # positive | negative -- feedback do usuário numa resposta da IA
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())
