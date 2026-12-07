import uuid
from datetime import datetime

from sqlalchemy import ForeignKey
from sqlalchemy.dialects.postgresql import UUID as PGUUID
from sqlalchemy.orm import Mapped, mapped_column
from sqlalchemy.sql import func

from core.database import Base, TenantScopedMixin


class Tip(Base, TenantScopedMixin):
    """Employee-created tips, optionally tied to an indicator (the design notes 'Dicas')."""

    __tablename__ = "tips"

    id: Mapped[int] = mapped_column(primary_key=True)
    indicator_id: Mapped[int | None] = mapped_column(ForeignKey("indicators.id"))
    title: Mapped[str]
    content: Mapped[str]
    created_by_user_id: Mapped[uuid.UUID] = mapped_column(PGUUID(as_uuid=True), ForeignKey("users.id"))
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())


class GuideItem(Base, TenantScopedMixin):
    """Admin-curated reference content (the design notes 'Guia')."""

    __tablename__ = "guide_items"

    id: Mapped[int] = mapped_column(primary_key=True)
    title: Mapped[str]
    category: Mapped[str] = mapped_column(default="geral")
    content: Mapped[str]
    created_by_user_id: Mapped[uuid.UUID | None] = mapped_column(PGUUID(as_uuid=True), ForeignKey("users.id"))
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())
