import uuid
from datetime import date, datetime

from sqlalchemy import Date, ForeignKey, UniqueConstraint
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.dialects.postgresql import UUID as PGUUID
from sqlalchemy.orm import Mapped, mapped_column
from sqlalchemy.sql import func

from core.database import Base, TenantScopedMixin


class CycleSnapshot(Base, TenantScopedMixin):
    """Permanent cache of a CLOSED cycle's computed result payload (generalizes a closed-period
    cache pattern used elsewhere in the org). Open/current cycles live in Redis instead (short
    TTL); see services/cycle_cache.py. Must be invalidated (deleted) if daily_results inside its
    date range are written/corrected after the snapshot was taken -- see
    cycle_cache.invalidate_if_closed.
    """

    __tablename__ = "cycle_snapshots"
    __table_args__ = (
        UniqueConstraint("tenant_id", "user_id", "attribute_value_id", "cycle_year", "cycle_month"),
    )

    id: Mapped[uuid.UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(PGUUID(as_uuid=True), ForeignKey("users.id"))
    attribute_value_id: Mapped[str] = mapped_column(default="all")
    cycle_year: Mapped[int]
    cycle_month: Mapped[int]
    start_date: Mapped[date] = mapped_column(Date)
    end_date: Mapped[date] = mapped_column(Date)
    payload_json: Mapped[dict] = mapped_column(JSONB)
    computed_at: Mapped[datetime] = mapped_column(server_default=func.now())
