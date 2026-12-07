import re

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, EmailStr, field_validator
from sqlalchemy import select
from sqlalchemy.orm import Session

from core.database import get_db
from core.rate_limit import ip_rate_limit
from core.security import create_access_token, hash_password
from models.tenant import Tenant
from models.user import User
from services import audit

router = APIRouter(prefix="/onboarding", tags=["onboarding"])

# Reused pattern: 5 signups/hour per IP, to slow down automated
# tenant-creation abuse without needing a CAPTCHA.
_SIGNUP_RATE_LIMIT = ip_rate_limit(5, 3600)

_SLUG_RE = re.compile(r"^[a-z0-9](?:[a-z0-9-]{1,48}[a-z0-9])?$")


class SignupRequest(BaseModel):
    company_name: str
    slug: str
    admin_name: str
    admin_email: EmailStr
    admin_password: str
    closing_day: int = 25
    timezone: str = "America/Sao_Paulo"

    @field_validator("slug")
    @classmethod
    def validate_slug(cls, value: str) -> str:
        if not _SLUG_RE.match(value):
            raise ValueError("slug deve conter apenas letras minúsculas, números e hífens")
        return value

    @field_validator("admin_password")
    @classmethod
    def validate_password(cls, value: str) -> str:
        if len(value) < 8:
            raise ValueError("senha deve ter ao menos 8 caracteres")
        return value

    @field_validator("closing_day")
    @classmethod
    def validate_closing_day(cls, value: int) -> int:
        if not 1 <= value <= 28:
            raise ValueError("closing_day deve estar entre 1 e 28")
        return value


class SignupResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    tenant_id: str
    tenant_slug: str


@router.post("/signup", response_model=SignupResponse, status_code=status.HTTP_201_CREATED)
def signup(
    body: SignupRequest, db: Session = Depends(get_db), _rl: None = Depends(_SIGNUP_RATE_LIMIT)
) -> SignupResponse:
    """The ONLY endpoint allowed to create a `tenants` row. Creates the tenant and its first
    tenant_admin user in a single transaction so a signup can never leave an orphaned tenant with
    no admin able to log in."""

    existing = db.scalar(select(Tenant).where(Tenant.slug == body.slug))
    if existing is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, "Esse identificador de empresa já está em uso")

    tenant = Tenant(
        slug=body.slug,
        name=body.company_name,
        closing_day=body.closing_day,
        timezone=body.timezone,
    )
    db.add(tenant)
    db.flush()  # assigns tenant.id without committing

    admin = User(
        tenant_id=tenant.id,
        email=body.admin_email,
        password_hash=hash_password(body.admin_password),
        name=body.admin_name,
        role="tenant_admin",
    )
    db.add(admin)
    db.commit()
    db.refresh(tenant)
    db.refresh(admin)
    audit.log(db, tenant.id, admin.id, "tenant.signup", {"slug": tenant.slug})

    token = create_access_token(user_id=str(admin.id), tenant_id=str(tenant.id), role=admin.role)
    return SignupResponse(access_token=token, tenant_id=str(tenant.id), tenant_slug=tenant.slug)
