from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from core.database import get_db
from core.deps import get_current_user, require_tenant_admin
from models.indicator import Indicator, IndicatorTier
from models.user import User
from services import audit

router = APIRouter(prefix="/indicators/{indicator_id}/tiers", tags=["tiers"])


class TierIn(BaseModel):
    tier_index: int
    label: str
    color_hex: str
    icon_key: str | None = None
    icon_circle_url: str | None = None
    icon_bold_url: str | None = None
    hit_min: float
    hit_max: float
    earn_rate: float
    active: bool = True


class TierOut(TierIn):
    id: int
    indicator_id: int


def _get_indicator_or_404(db: Session, indicator_id: int, tenant_id) -> Indicator:
    ind = db.scalar(select(Indicator).where(Indicator.id == indicator_id, Indicator.tenant_id == tenant_id))
    if ind is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Indicador não encontrado")
    return ind


def _to_out(tier: IndicatorTier) -> TierOut:
    return TierOut(
        id=tier.id,
        indicator_id=tier.indicator_id,
        tier_index=tier.tier_index,
        label=tier.label,
        color_hex=tier.color_hex,
        icon_key=tier.icon_key,
        icon_circle_url=tier.icon_circle_url,
        icon_bold_url=tier.icon_bold_url,
        hit_min=tier.hit_min,
        hit_max=tier.hit_max,
        earn_rate=tier.earn_rate,
        active=tier.active,
    )


def _validate_no_overlap(existing: list[IndicatorTier], candidate: TierIn, exclude_id: int | None = None) -> None:
    if candidate.hit_min > candidate.hit_max:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "hit_min não pode ser maior que hit_max")
    for other in existing:
        if other.id == exclude_id or not other.active:
            continue
        if candidate.hit_min <= other.hit_max and other.hit_min <= candidate.hit_max:
            raise HTTPException(
                status.HTTP_409_CONFLICT,
                f"Faixa sobrepõe a faixa existente '{other.label}' ({other.hit_min}-{other.hit_max})",
            )


@router.get("", response_model=list[TierOut])
def list_tiers(
    indicator_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> list[TierOut]:
    _get_indicator_or_404(db, indicator_id, user.tenant_id)
    rows = db.scalars(
        select(IndicatorTier)
        .where(IndicatorTier.indicator_id == indicator_id, IndicatorTier.tenant_id == user.tenant_id)
        .order_by(IndicatorTier.tier_index)
    ).all()
    return [_to_out(r) for r in rows]


@router.post("", response_model=TierOut, status_code=status.HTTP_201_CREATED)
def create_tier(
    indicator_id: int,
    body: TierIn,
    user: User = Depends(require_tenant_admin),
    db: Session = Depends(get_db),
) -> TierOut:
    _get_indicator_or_404(db, indicator_id, user.tenant_id)
    existing = db.scalars(
        select(IndicatorTier).where(
            IndicatorTier.indicator_id == indicator_id, IndicatorTier.tenant_id == user.tenant_id
        )
    ).all()
    _validate_no_overlap(list(existing), body)

    tier = IndicatorTier(tenant_id=user.tenant_id, indicator_id=indicator_id, **body.model_dump())
    db.add(tier)
    db.commit()
    db.refresh(tier)
    audit.log(db, user.tenant_id, user.id, "tier.create", {"indicator_id": indicator_id, "tier_id": tier.id})
    return _to_out(tier)


@router.put("/{tier_id}", response_model=TierOut)
def update_tier(
    indicator_id: int,
    tier_id: int,
    body: TierIn,
    user: User = Depends(require_tenant_admin),
    db: Session = Depends(get_db),
) -> TierOut:
    _get_indicator_or_404(db, indicator_id, user.tenant_id)
    tier = db.scalar(
        select(IndicatorTier).where(IndicatorTier.id == tier_id, IndicatorTier.tenant_id == user.tenant_id)
    )
    if tier is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Faixa não encontrada")

    existing = db.scalars(
        select(IndicatorTier).where(
            IndicatorTier.indicator_id == indicator_id, IndicatorTier.tenant_id == user.tenant_id
        )
    ).all()
    _validate_no_overlap(list(existing), body, exclude_id=tier_id)

    for field, value in body.model_dump().items():
        setattr(tier, field, value)
    db.commit()
    db.refresh(tier)
    audit.log(db, user.tenant_id, user.id, "tier.update", {"indicator_id": indicator_id, "tier_id": tier.id})
    return _to_out(tier)


@router.delete("/{tier_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_tier(
    indicator_id: int,
    tier_id: int,
    user: User = Depends(require_tenant_admin),
    db: Session = Depends(get_db),
) -> None:
    _get_indicator_or_404(db, indicator_id, user.tenant_id)
    tier = db.scalar(
        select(IndicatorTier).where(IndicatorTier.id == tier_id, IndicatorTier.tenant_id == user.tenant_id)
    )
    if tier is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Faixa não encontrada")
    db.delete(tier)
    db.commit()
    audit.log(db, user.tenant_id, user.id, "tier.delete", {"indicator_id": indicator_id, "tier_id": tier_id})
