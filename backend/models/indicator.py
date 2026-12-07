from sqlalchemy import ForeignKey, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from core.database import Base, TenantScopedMixin

# format: 1=percentage, 3=integer, 4=hour/duration -- numeric codes kept faithful to the reference
# platform's convention so the legacy_factor normalizer's formulas (see services/calculation.py)
# line up with the regression fixtures pulled from real captured samples.
FORMAT_PERCENTAGE = 1
FORMAT_INTEGER = 3
FORMAT_HOUR = 4

NORMALIZATION_STRATEGIES = ("simple_ratio", "legacy_factor")


class Indicator(Base, TenantScopedMixin):
    __tablename__ = "indicators"
    __table_args__ = (UniqueConstraint("tenant_id", "name"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str]
    description: Mapped[str | None]
    format: Mapped[int] = mapped_column(default=FORMAT_INTEGER)
    decimal_places: Mapped[int] = mapped_column(default=2)
    compound: Mapped[bool] = mapped_column(default=False)

    normalization_strategy: Mapped[str] = mapped_column(default="simple_ratio")
    factor_f0: Mapped[float | None]
    factor_f1: Mapped[float | None]
    factor_f2: Mapped[float | None]
    factor_f3: Mapped[float | None]

    max_coins: Mapped[float] = mapped_column(default=0)
    sort_order: Mapped[int] = mapped_column(default=0)
    visible_home: Mapped[bool] = mapped_column(default=True)
    active: Mapped[bool] = mapped_column(default=True)


class SubIndicator(Base, TenantScopedMixin):
    """Composition for compound indicators."""

    __tablename__ = "sub_indicators"

    indicator_id: Mapped[int] = mapped_column(ForeignKey("indicators.id"), primary_key=True)
    sub_indicator_id: Mapped[int] = mapped_column(ForeignKey("indicators.id"), primary_key=True)
    weight: Mapped[float] = mapped_column(default=1)


class IndicatorTier(Base, TenantScopedMixin):
    """Generalizes the source platform's Group/Faixa AND its per-tier coin-earn-rate into one
    tenant-configurable table. `tier_index` count is free per tenant -- NOT fixed at 4."""

    __tablename__ = "indicator_tiers"
    __table_args__ = (UniqueConstraint("tenant_id", "indicator_id", "tier_index", "effective_from"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    indicator_id: Mapped[int] = mapped_column(ForeignKey("indicators.id"))
    tier_index: Mapped[int]  # 0 = best tier, ascending
    label: Mapped[str]
    color_hex: Mapped[str]
    icon_key: Mapped[str | None]
    icon_circle_url: Mapped[str | None]
    icon_bold_url: Mapped[str | None]
    hit_min: Mapped[float]
    hit_max: Mapped[float]
    earn_rate: Mapped[float]  # 0..1 fraction of max_coins earned in this tier
    effective_from: Mapped[str | None]  # ISO date, optional scheduled tier changes
    effective_to: Mapped[str | None]
    active: Mapped[bool] = mapped_column(default=True)
