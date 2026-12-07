from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from core.security import hash_api_key
from models.ingestion import ApiKey, IngestionBatch
from models.tenant import Tenant
from services.ingestion_common import process_rows


class ApiKeyInvalid(Exception):
    pass


class ApiKeyRevoked(Exception):
    pass


def resolve_api_key(db: Session, raw_key: str) -> ApiKey:
    """No tenant filter here by design -- resolving WHICH tenant a key belongs to is the whole
    point, mirroring the same pre-auth pattern used by routers/auth.py's login lookup. The ORM's
    tenant-isolation guard (core/database.py) is a no-op here since no tenant context is set yet."""
    key_hash = hash_api_key(raw_key)
    key = db.scalar(select(ApiKey).where(ApiKey.key_hash == key_hash))
    if key is None:
        raise ApiKeyInvalid("API key inválida")
    if not key.active or key.revoked_at is not None:
        raise ApiKeyRevoked("API key revogada")
    key.last_used_at = datetime.now(timezone.utc)
    db.commit()
    return key


def ingest_via_api(db: Session, tenant: Tenant, api_key: ApiKey, rows: list[dict]) -> dict:
    batch = IngestionBatch(
        tenant_id=tenant.id,
        source="api_ingestion",
        api_key_id=api_key.id,
        row_count=len(rows),
        status="processing",
    )
    db.add(batch)
    db.commit()
    db.refresh(batch)

    success_count, error_count, errors = process_rows(db, tenant, batch, rows, source="api_ingestion")

    batch.success_count = success_count
    batch.error_count = error_count
    batch.error_log = {"errors": errors[:200]}
    batch.status = "failed" if success_count == 0 and error_count > 0 else "completed"
    batch.completed_at = datetime.now(timezone.utc)
    db.commit()

    return {
        "batch_id": str(batch.id),
        "success_count": success_count,
        "error_count": error_count,
        "errors": errors[:20],
    }
