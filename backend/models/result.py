import uuid
from datetime import date, datetime

from sqlalchemy import Date, ForeignKey, UniqueConstraint
from sqlalchemy.dialects.postgresql import UUID as PGUUID
from sqlalchemy.orm import Mapped, mapped_column
from sqlalchemy.sql import func

from core.database import Base, TenantScopedMixin


class DailyResult(Base, TenantScopedMixin):
    """One row per user + indicator + date (+ attribute). Raw input plus cached normalized values."""

    __tablename__ = "daily_results"
    __table_args__ = (
        UniqueConstraint("tenant_id", "user_id", "indicator_id", "attribute_value_id", "date"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[uuid.UUID] = mapped_column(PGUUID(as_uuid=True), ForeignKey("users.id"))
    indicator_id: Mapped[int] = mapped_column(ForeignKey("indicators.id"))
    attribute_value_id: Mapped[uuid.UUID | None] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("attribute_values.id")
    )
    date: Mapped[date] = mapped_column(Date)

    original_result: Mapped[float]
    original_goal: Mapped[float]

    # Normalized/derived values, recomputed on every write by services/calculation.py
    result: Mapped[float | None]
    goal: Mapped[float | None]
    hit: Mapped[float | None]
    tier_index: Mapped[int | None]
    earned: Mapped[float] = mapped_column(default=0)
    max_to_earn: Mapped[float] = mapped_column(default=0)

    source: Mapped[str] = mapped_column(default="manual")  # manual | csv_import | api_ingestion
    ingestion_batch_id: Mapped[uuid.UUID | None] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("ingestion_batches.id")
    )

    created_at: Mapped[datetime] = mapped_column(server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(server_default=func.now(), onupdate=func.now())
