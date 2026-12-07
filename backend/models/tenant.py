import uuid
from datetime import datetime

from sqlalchemy import ForeignKey
from sqlalchemy.dialects.postgresql import UUID as PGUUID
from sqlalchemy.orm import Mapped, mapped_column
from sqlalchemy.sql import func

from core.database import Base


class Tenant(Base):
    """Root of the multi-tenant model. Deliberately NOT TenantScopedMixin -- it IS the tenant."""

    __tablename__ = "tenants"

    id: Mapped[uuid.UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    slug: Mapped[str] = mapped_column(unique=True, index=True)
    name: Mapped[str]
    custom_domain: Mapped[str | None] = mapped_column(unique=True)

    closing_day: Mapped[int] = mapped_column(default=25)
    timezone: Mapped[str] = mapped_column(default="America/Sao_Paulo")
    locale: Mapped[str] = mapped_column(default="pt-BR")

    # Nullable FK: no indicator can be marked "coins" until the tenant creates at least one.
    coins_indicator_id: Mapped[int | None] = mapped_column(ForeignKey("indicators.id", use_alter=True))
    session_time_seconds: Mapped[int] = mapped_column(default=21600)

    logo_url: Mapped[str | None]
    primary_color: Mapped[str] = mapped_column(default="#CC785C")
    accent_color: Mapped[str] = mapped_column(default="#A8503D")

    # Assistente de IA (backend/rag/) -- nome e tom de personalidade por tenant.
    assistant_name: Mapped[str] = mapped_column(default="Sandrinho o Analista")
    persona_blurb: Mapped[str | None]

    active: Mapped[bool] = mapped_column(default=True)
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())
