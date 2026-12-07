from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from core.database import get_db
from core.deps import get_current_user, require_tenant_admin
from models.indicator import NORMALIZATION_STRATEGIES, Indicator
from models.user import User
from services import audit
from services.calculation import determine_tier, format_value, get_active_tiers, normalize

router = APIRouter(prefix="/indicators", tags=["indicators"])


class IndicatorIn(BaseModel):
    name: str = Field(min_length=1)
    description: str | None = None
    format: int = 3
    decimal_places: int = 2
    compound: bool = False
    normalization_strategy: str = "simple_ratio"
    factor_f0: float | None = None
    factor_f1: float | None = None
    factor_f2: float | None = None
    factor_f3: float | None = None
    max_coins: float = 0
    sort_order: int = 0
    visible_home: bool = True
    active: bool = True


class IndicatorOut(IndicatorIn):
    id: int


def _validate_strategy(strategy: str) -> None:
    if strategy not in NORMALIZATION_STRATEGIES:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, f"normalization_strategy inválida: {strategy}")


def _to_out(ind: Indicator) -> IndicatorOut:
    return IndicatorOut(
        id=ind.id,
        name=ind.name,
        description=ind.description,
        format=ind.format,
        decimal_places=ind.decimal_places,
        compound=ind.compound,
        normalization_strategy=ind.normalization_strategy,
        factor_f0=ind.factor_f0,
        factor_f1=ind.factor_f1,
        factor_f2=ind.factor_f2,
        factor_f3=ind.factor_f3,
        max_coins=ind.max_coins,
        sort_order=ind.sort_order,
        visible_home=ind.visible_home,
        active=ind.active,
    )


@router.get("", response_model=list[IndicatorOut])
def list_indicators(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> list[IndicatorOut]:
    rows = db.scalars(
        select(Indicator).where(Indicator.tenant_id == user.tenant_id).order_by(Indicator.sort_order)
    ).all()
    return [_to_out(r) for r in rows]


@router.post("", response_model=IndicatorOut, status_code=status.HTTP_201_CREATED)
def create_indicator(
    body: IndicatorIn,
    user: User = Depends(require_tenant_admin),
    db: Session = Depends(get_db),
) -> IndicatorOut:
    _validate_strategy(body.normalization_strategy)
    existing = db.scalar(
        select(Indicator).where(Indicator.tenant_id == user.tenant_id, Indicator.name == body.name)
    )
    if existing is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, "Já existe um indicador com esse nome")

    ind = Indicator(tenant_id=user.tenant_id, **body.model_dump())
    db.add(ind)
    db.commit()
    db.refresh(ind)
    audit.log(db, user.tenant_id, user.id, "indicator.create", {"indicator_id": ind.id, "name": ind.name})
    return _to_out(ind)


@router.put("/{indicator_id}", response_model=IndicatorOut)
def update_indicator(
    indicator_id: int,
    body: IndicatorIn,
    user: User = Depends(require_tenant_admin),
    db: Session = Depends(get_db),
) -> IndicatorOut:
    _validate_strategy(body.normalization_strategy)
    ind = db.scalar(select(Indicator).where(Indicator.id == indicator_id, Indicator.tenant_id == user.tenant_id))
    if ind is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Indicador não encontrado")
    for field, value in body.model_dump().items():
        setattr(ind, field, value)
    db.commit()
    db.refresh(ind)
    audit.log(db, user.tenant_id, user.id, "indicator.update", {"indicator_id": ind.id})
    return _to_out(ind)


@router.delete("/{indicator_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_indicator(
    indicator_id: int,
    user: User = Depends(require_tenant_admin),
    db: Session = Depends(get_db),
) -> None:
    ind = db.scalar(select(Indicator).where(Indicator.id == indicator_id, Indicator.tenant_id == user.tenant_id))
    if ind is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Indicador não encontrado")
    db.delete(ind)
    db.commit()
    audit.log(db, user.tenant_id, user.id, "indicator.delete", {"indicator_id": indicator_id})


class SimulateIn(BaseModel):
    original_result: float
    original_goal: float


class SimulateOut(BaseModel):
    result: float
    goal: float
    hit: float
    resultFormated: str
    goalFormated: str
    tier_label: str | None
    tier_color_hex: str | None
    tier_index: int | None


@router.post("/{indicator_id}/simulate", response_model=SimulateOut)
def simulate_indicator(
    indicator_id: int,
    body: SimulateIn,
    user: User = Depends(require_tenant_admin),
    db: Session = Depends(get_db),
) -> SimulateOut:
    """Lets an admin preview how a given raw input would normalize/tier under the indicator's
    CURRENT (possibly unsaved-in-DB-yet, since this reads the already-persisted config) settings
    -- used by the admin UI's formula/tier editor to avoid trial-and-error via real data entry."""
    ind = db.scalar(select(Indicator).where(Indicator.id == indicator_id, Indicator.tenant_id == user.tenant_id))
    if ind is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Indicador não encontrado")

    norm = normalize(ind, body.original_result, body.original_goal)
    tiers = get_active_tiers(db, user.tenant_id, indicator_id)
    tier = determine_tier(tiers, norm.hit)

    return SimulateOut(
        result=norm.result,
        goal=norm.goal,
        hit=norm.hit,
        resultFormated=format_value(norm.result, ind.format, ind.decimal_places),
        goalFormated=format_value(norm.goal, ind.format, ind.decimal_places),
        tier_label=tier.label if tier else None,
        tier_color_hex=tier.color_hex if tier else None,
        tier_index=tier.tier_index if tier else None,
    )
