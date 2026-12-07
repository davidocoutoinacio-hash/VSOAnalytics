from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy.orm import Session

from core.database import get_db
from core.deps import require_tenant_admin
from models.tenant import Tenant
from models.user import User
from services import audit

router = APIRouter(prefix="/tenants", tags=["tenants"])


class TenantResponse(BaseModel):
    id: str
    slug: str
    name: str
    custom_domain: str | None
    closing_day: int
    timezone: str
    locale: str
    coins_indicator_id: int | None
    logo_url: str | None
    primary_color: str
    accent_color: str
    assistant_name: str
    persona_blurb: str | None


class TenantUpdateRequest(BaseModel):
    name: str | None = None
    custom_domain: str | None = None
    closing_day: int | None = None
    timezone: str | None = None
    locale: str | None = None
    coins_indicator_id: int | None = None
    logo_url: str | None = None
    primary_color: str | None = None
    accent_color: str | None = None
    assistant_name: str | None = None
    persona_blurb: str | None = None


def _to_response(tenant: Tenant) -> TenantResponse:
    return TenantResponse(
        id=str(tenant.id),
        slug=tenant.slug,
        name=tenant.name,
        custom_domain=tenant.custom_domain,
        closing_day=tenant.closing_day,
        timezone=tenant.timezone,
        locale=tenant.locale,
        coins_indicator_id=tenant.coins_indicator_id,
        logo_url=tenant.logo_url,
        primary_color=tenant.primary_color,
        accent_color=tenant.accent_color,
        assistant_name=tenant.assistant_name,
        persona_blurb=tenant.persona_blurb,
    )


@router.get("/me", response_model=TenantResponse)
def get_my_tenant(user: User = Depends(require_tenant_admin), db: Session = Depends(get_db)) -> TenantResponse:
    tenant = db.get(Tenant, user.tenant_id)
    return _to_response(tenant)


@router.put("/me", response_model=TenantResponse)
def update_my_tenant(
    body: TenantUpdateRequest,
    user: User = Depends(require_tenant_admin),
    db: Session = Depends(get_db),
) -> TenantResponse:
    tenant = db.get(Tenant, user.tenant_id)
    for field, value in body.model_dump(exclude_unset=True).items():
        setattr(tenant, field, value)
    db.commit()
    db.refresh(tenant)
    audit.log(db, tenant.id, user.id, "tenant.update", body.model_dump(exclude_unset=True))
    return _to_response(tenant)
