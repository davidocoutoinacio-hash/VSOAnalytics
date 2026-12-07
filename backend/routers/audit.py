from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from core.database import get_db
from core.deps import require_tenant_admin
from models.audit import AuditLog
from models.user import User

router = APIRouter(prefix="/admin/audit", tags=["audit"])


class AuditEntry(BaseModel):
    id: int
    user_id: str | None
    action: str
    metadata: dict | None
    created_at: str


@router.get("", response_model=list[AuditEntry])
def list_audit_log(
    limit: int = Query(default=50, le=200),
    offset: int = Query(default=0),
    admin: User = Depends(require_tenant_admin),
    db: Session = Depends(get_db),
) -> list[AuditEntry]:
    rows = db.scalars(
        select(AuditLog)
        .where(AuditLog.tenant_id == admin.tenant_id)
        .order_by(AuditLog.created_at.desc())
        .limit(limit)
        .offset(offset)
    ).all()
    return [
        AuditEntry(
            id=r.id,
            user_id=str(r.user_id) if r.user_id else None,
            action=r.action,
            metadata=r.log_metadata,
            created_at=r.created_at.isoformat(),
        )
        for r in rows
    ]
