from fastapi import APIRouter, Depends, Header, HTTPException, status
from pydantic import BaseModel
from sqlalchemy.orm import Session

from core.database import get_db
from core.rate_limit import check_rate_limit
from models.tenant import Tenant
from services.ingestion_api import ApiKeyInvalid, ApiKeyRevoked, ingest_via_api, resolve_api_key

router = APIRouter(prefix="/public/v1", tags=["public-ingestion"])


class ResultIn(BaseModel):
    identification: str
    indicator_name: str
    date: str
    original_result: float
    original_goal: float
    attribute_value: str | None = None


class IngestResponse(BaseModel):
    batch_id: str
    success_count: int
    error_count: int
    errors: list[dict]


@router.post("/results", response_model=IngestResponse)
def push_results(
    body: list[ResultIn],
    x_api_key: str = Header(..., alias="X-Api-Key"),
    db: Session = Depends(get_db),
) -> IngestResponse:
    """Public, unauthenticated-by-JWT ingestion endpoint for tenants to push results from their
    own systems. Tenant is resolved ONLY from the API key hash -- the request body carries no
    tenant identifier and none is trusted from it."""
    try:
        api_key = resolve_api_key(db, x_api_key)
    except ApiKeyInvalid as exc:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, str(exc)) from exc
    except ApiKeyRevoked as exc:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, str(exc)) from exc

    if not check_rate_limit(f"apikey:{api_key.id}", limit=120, window_seconds=60):
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, "Limite de requisições excedido")

    tenant = db.get(Tenant, api_key.tenant_id)
    result = ingest_via_api(db, tenant, api_key, [r.model_dump() for r in body])
    return IngestResponse(**result)
