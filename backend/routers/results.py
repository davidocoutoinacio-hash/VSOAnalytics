from datetime import date

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from core.database import get_db
from core.deps import get_current_user
from models.attribute import Attribute, AttributeValue
from models.tenant import Tenant
from models.user import User
from services.calculation import cycle_for_date, cycle_range
from services.cycle_cache import get_monthly_result

router = APIRouter(prefix="/results", tags=["results"])


class AttributeOption(BaseModel):
    id: str
    name: str
    value: str


class AttributesResponse(BaseModel):
    primaryAttributes: list[AttributeOption]


@router.get("/attributes", response_model=AttributesResponse)
def get_attributes(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> AttributesResponse:
    options = [AttributeOption(id="-1", name="TODOS", value="TODOS")]
    primary_attrs = db.scalars(
        select(Attribute).where(Attribute.tenant_id == user.tenant_id, Attribute.is_primary.is_(True))
    ).all()
    for attr in primary_attrs:
        values = db.scalars(
            select(AttributeValue).where(
                AttributeValue.attribute_id == attr.id,
                AttributeValue.tenant_id == user.tenant_id,
                AttributeValue.active.is_(True),
            )
        ).all()
        options.extend(AttributeOption(id=str(v.id), name=v.name, value=v.value) for v in values)
    return AttributesResponse(primaryAttributes=options)


@router.get("/monthly")
def get_monthly(
    year: int = Query(...),
    month: int = Query(...),
    attribute_id: str | None = Query(default=None),
    show_days: bool = Query(default=False),
    refresh: bool = Query(default=False),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    tenant = db.get(Tenant, user.tenant_id)
    attr_filter = attribute_id if (attribute_id and attribute_id != "-1") else None
    payload, was_cached = get_monthly_result(
        db, tenant, user.id, year, month, attribute_value_id=attr_filter, show_days=show_days, refresh=refresh
    )
    payload["_cached"] = was_cached
    return payload


class StatusResponse(BaseModel):
    name: str
    avatar_url: str | None
    tenant_name: str
    tenant_slug: str
    coins_indicator_id: int | None
    closing_day: int
    timezone: str
    primary_color: str
    accent_color: str
    logo_url: str | None
    cycle_start: str
    cycle_end: str


@router.get("/status", response_model=StatusResponse)
def get_status(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> StatusResponse:
    tenant = db.get(Tenant, user.tenant_id)
    today = date.today()
    year, month = cycle_for_date(tenant.closing_day, today)
    start_date, end_date = cycle_range(tenant.closing_day, year, month)

    return StatusResponse(
        name=user.name,
        avatar_url=user.avatar_url,
        tenant_name=tenant.name,
        tenant_slug=tenant.slug,
        coins_indicator_id=tenant.coins_indicator_id,
        closing_day=tenant.closing_day,
        timezone=tenant.timezone,
        primary_color=tenant.primary_color,
        accent_color=tenant.accent_color,
        logo_url=tenant.logo_url,
        cycle_start=start_date.isoformat(),
        cycle_end=end_date.isoformat(),
    )
