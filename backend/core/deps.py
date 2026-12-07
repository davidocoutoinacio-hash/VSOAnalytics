import uuid

from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session

from core.database import get_db
from core.security import decode_access_token
from core.tenancy import set_current_tenant
from models.user import User

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/auth/login")


def get_current_user(
    token: str = Depends(oauth2_scheme),
    db: Session = Depends(get_db),
) -> User:
    try:
        payload = decode_access_token(token)
    except ValueError:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Token inválido ou expirado")

    user_id = payload.get("sub")
    tenant_id = payload.get("tid")
    if not user_id or not tenant_id:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Token malformado")

    # Set tenant context BEFORE querying so the ORM-level isolation guard (core/database.py)
    # applies even to this very lookup.
    set_current_tenant(uuid.UUID(tenant_id))

    user = db.get(User, uuid.UUID(user_id))
    if user is None or not user.active:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Usuário não encontrado ou inativo")

    # Layer 1 of tenant isolation: reject a token whose claimed tenant doesn't match the user's
    # actual tenant (defends against a forged/stale token surviving a tenant reassignment).
    if str(user.tenant_id) != tenant_id:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Token não corresponde ao tenant do usuário")

    return user


def require_tenant_admin(user: User = Depends(get_current_user)) -> User:
    if user.role != "tenant_admin":
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Requer permissão de administrador")
    return user


def require_manager_or_admin(user: User = Depends(get_current_user)) -> User:
    if user.role not in ("manager", "tenant_admin"):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Requer permissão de gestor ou administrador")
    return user
