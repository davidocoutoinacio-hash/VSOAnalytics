import uuid

from fastapi import APIRouter, Depends, HTTPException, UploadFile, status
from fastapi.responses import PlainTextResponse
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from core.database import get_db
from core.deps import require_manager_or_admin
from models.indicator import Indicator
from models.ingestion import IngestionBatch
from models.tenant import Tenant
from models.user import User
from services import audit
from services.ingestion_csv import CsvFormatError, build_template, process_csv

router = APIRouter(prefix="/admin/ingestion/csv", tags=["ingestion"])


@router.get("/template")
def get_template(admin: User = Depends(require_manager_or_admin), db: Session = Depends(get_db)) -> PlainTextResponse:
    names = list(
        db.scalars(
            select(Indicator.name).where(Indicator.tenant_id == admin.tenant_id, Indicator.active.is_(True))
        ).all()
    )
    csv_text = build_template(names)
    return PlainTextResponse(
        csv_text, media_type="text/csv", headers={"Content-Disposition": "attachment; filename=vora_template.csv"}
    )


class BatchOut(BaseModel):
    id: str
    filename: str | None
    row_count: int
    success_count: int
    error_count: int
    status: str
    error_log: dict | None
    created_at: str


def _to_out(b: IngestionBatch) -> BatchOut:
    return BatchOut(
        id=str(b.id),
        filename=b.filename,
        row_count=b.row_count,
        success_count=b.success_count,
        error_count=b.error_count,
        status=b.status,
        error_log=b.error_log,
        created_at=b.created_at.isoformat(),
    )


@router.post("", response_model=BatchOut, status_code=status.HTTP_201_CREATED)
async def upload_csv(
    file: UploadFile,
    admin: User = Depends(require_manager_or_admin),
    db: Session = Depends(get_db),
) -> BatchOut:
    tenant = db.get(Tenant, admin.tenant_id)
    raw_bytes = await file.read()

    batch = IngestionBatch(
        tenant_id=admin.tenant_id,
        source="csv_import",
        created_by_user_id=admin.id,
        filename=file.filename,
        status="processing",
    )
    db.add(batch)
    db.commit()
    db.refresh(batch)

    try:
        process_csv(db, tenant, batch, raw_bytes)
    except CsvFormatError as exc:
        batch.status = "failed"
        batch.error_log = {"errors": [{"line": 1, "error": str(exc)}]}
        db.commit()
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, str(exc)) from exc

    db.refresh(batch)
    audit.log(
        db, admin.tenant_id, admin.id, "ingestion.csv_upload",
        {"batch_id": str(batch.id), "success_count": batch.success_count, "error_count": batch.error_count},
    )
    return _to_out(batch)


@router.get("/batches", response_model=list[BatchOut])
def list_batches(
    admin: User = Depends(require_manager_or_admin), db: Session = Depends(get_db)
) -> list[BatchOut]:
    rows = db.scalars(
        select(IngestionBatch)
        .where(IngestionBatch.tenant_id == admin.tenant_id, IngestionBatch.source == "csv_import")
        .order_by(IngestionBatch.created_at.desc())
        .limit(50)
    ).all()
    return [_to_out(b) for b in rows]


@router.get("/batches/{batch_id}", response_model=BatchOut)
def get_batch(
    batch_id: str, admin: User = Depends(require_manager_or_admin), db: Session = Depends(get_db)
) -> BatchOut:
    batch = db.scalar(
        select(IngestionBatch).where(IngestionBatch.id == uuid.UUID(batch_id), IngestionBatch.tenant_id == admin.tenant_id)
    )
    if batch is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Lote não encontrado")
    return _to_out(batch)
