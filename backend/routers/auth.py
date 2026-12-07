from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from core.database import get_db
from core.deps import get_current_user
from core.rate_limit import check_login_lockout, clear_login_failures, register_login_failure
from core.security import create_access_token, get_jwks, verify_password
from models.tenant import Tenant
from models.user import User
from services import audit

router = APIRouter(prefix="/auth", tags=["auth"])


class LoginRequest(BaseModel):
    tenant_slug: str
    email: str
    password: str


class LoginResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    role: str
    name: str
    tenant_name: str
    # Fase 5 -- identidade central do ecossistema: outros serviços (ex. outro serviço interno) usam esses
    # ids pra resolver de volta o registro local deles, sem precisar decodificar o JWT.
    user_id: str
    tenant_id: str


class MeResponse(BaseModel):
    id: str
    name: str
    email: str
    role: str
    tenant_id: str
    tenant_name: str


@router.post("/login", response_model=LoginResponse)
def login(body: LoginRequest, db: Session = Depends(get_db)) -> LoginResponse:
    # No tenant context is set yet at this point in the request -- login is inherently the one
    # place that must look a user up WITHOUT already knowing which tenant to scope to. The
    # tenant_slug is the explicit scoping key here (layer 2 of the isolation design); the
    # ORM-level guard (layer 3) simply no-ops until set_current_tenant runs, later, in
    # get_current_user for subsequent requests.

    # Brute-force lockout is keyed by tenant_slug+email (not email alone) since emails are only
    # unique per-tenant here -- Reused pattern login endpoint (10 failures / 15min,
    # fail-open if Redis is down).
    lockout_key = f"{body.tenant_slug}:{body.email}".lower()
    check_login_lockout(lockout_key)

    tenant = db.scalar(select(Tenant).where(Tenant.slug == body.tenant_slug, Tenant.active.is_(True)))
    if tenant is None:
        register_login_failure(lockout_key)
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Credenciais inválidas")

    user = db.scalar(
        select(User).where(
            User.tenant_id == tenant.id,
            User.email == body.email,
            User.active.is_(True),
        )
    )
    if user is None or not verify_password(body.password, user.password_hash):
        register_login_failure(lockout_key)
        audit.log(db, tenant.id, user.id if user else None, "login_fail", {"email": body.email})
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Credenciais inválidas")

    clear_login_failures(lockout_key)
    audit.log(db, tenant.id, user.id, "login_ok", None)

    token = create_access_token(user_id=str(user.id), tenant_id=str(tenant.id), role=user.role)
    return LoginResponse(
        access_token=token, role=user.role, name=user.name, tenant_name=tenant.name,
        user_id=str(user.id), tenant_id=str(tenant.id),
    )


@router.get("/.well-known/jwks.json")
def jwks() -> dict:
    """Endpoint público (sem autenticação) -- qualquer serviço do ecossistema busca a chave
    pública aqui pra validar tokens emitidos pelo Vora, sem nunca precisar de um segredo
    compartilhado. Ver core/security.py::get_jwks."""
    return get_jwks()


@router.get("/me", response_model=MeResponse)
def me(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> MeResponse:
    tenant = db.get(Tenant, user.tenant_id)
    return MeResponse(
        id=str(user.id),
        name=user.name,
        email=user.email,
        role=user.role,
        tenant_id=str(user.tenant_id),
        tenant_name=tenant.name if tenant else "",
    )
