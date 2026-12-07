"""Best-effort audit log helper, matching this codebase's convention of swallowing failures for
non-critical side effects (an audit-log write must never fail the actual request)."""

from sqlalchemy.orm import Session

from models.audit import AuditLog


def log(db: Session, tenant_id, user_id, action: str, metadata: dict | None = None) -> None:
    try:
        db.add(AuditLog(tenant_id=tenant_id, user_id=user_id, action=action, log_metadata=metadata))
        db.commit()
    except Exception:
        db.rollback()
