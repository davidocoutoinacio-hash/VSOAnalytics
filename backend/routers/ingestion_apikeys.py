import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from core.database import get_db
from core.deps import require_tenant_admin
from core.security import generate_api_key
from models.ingestion import ApiKey
from models.user import User
from services import audit

router = APIRouter(prefix="/admin/ingestion/api-keys", tags=["ingestion"])


class ApiKeyIn(BaseModel):
    name: str


class ApiKeyOut(BaseModel):
    id: str
    name: str
    key_prefix: str
    active: bool
    last_used_at: str | None
    created_at: str


class ApiKeyCreated(ApiKeyOut):
    raw_key: str


def _to_out(k: ApiKey) -> ApiKeyOut:
    return ApiKeyOut(
        id=str(k.id),
        name=k.name,
        key_prefix=k.key_prefix,
        active=k.active,
        last_used_at=k.last_used_at.isoformat() if k.last_used_at else None,
        created_at=k.created_at.isoformat(),
    )


@router.get("", response_model=list[ApiKeyOut])
def list_keys(admin: User = Depends(require_tenant_admin), db: Session = Depends(get_db)) -> list[ApiKeyOut]:
    rows = db.scalars(
        select(ApiKey).where(ApiKey.tenant_id == admin.tenant_id).order_by(ApiKey.created_at.desc())
    ).all()
    return [_to_out(k) for k in rows]


@router.post("", response_model=ApiKeyCreated, status_code=status.HTTP_201_CREATED)
def create_key(
    body: ApiKeyIn, admin: User = Depends(require_tenant_admin), db: Session = Depends(get_db)
) -> ApiKeyCreated:
    raw_key, prefix, key_hash = generate_api_key()
    key = ApiKey(
        tenant_id=admin.tenant_id,
        name=body.name,
        key_prefix=prefix,
        key_hash=key_hash,
        created_by_user_id=admin.id,
    )
    db.add(key)
    db.commit()
    db.refresh(key)
    audit.log(db, admin.tenant_id, admin.id, "api_key.create", {"key_id": str(key.id), "name": key.name})
    return ApiKeyCreated(raw_key=raw_key, **_to_out(key).model_dump())


@router.delete("/{key_id}", status_code=status.HTTP_204_NO_CONTENT)
def revoke_key(
    key_id: str, admin: User = Depends(require_tenant_admin), db: Session = Depends(get_db)
) -> None:
    key = db.scalar(select(ApiKey).where(ApiKey.id == uuid.UUID(key_id), ApiKey.tenant_id == admin.tenant_id))
    if key is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Chave não encontrada")
    key.active = False
    key.revoked_at = datetime.now(timezone.utc)
    db.commit()
    audit.log(db, admin.tenant_id, admin.id, "api_key.revoke", {"key_id": key_id})
