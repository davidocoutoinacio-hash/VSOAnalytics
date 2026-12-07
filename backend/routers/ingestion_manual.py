import uuid
from datetime import date

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from core.database import get_db
from core.deps import require_manager_or_admin
from models.indicator import Indicator
from models.result import DailyResult
from models.tenant import Tenant
from models.user import User
from services.cycle_cache import invalidate_if_closed

router = APIRouter(prefix="/admin/results", tags=["ingestion"])


class ManualResultIn(BaseModel):
    user_id: str
    indicator_id: int
    date: date
    original_result: float
    original_goal: float
    attribute_value_id: str | None = None


class ManualResultOut(BaseModel):
    id: int
    user_id: str
    indicator_id: int
    date: date
    original_result: float
    original_goal: float


@router.post("/manual", response_model=ManualResultOut, status_code=status.HTTP_201_CREATED)
def create_manual_result(
    body: ManualResultIn,
    admin: User = Depends(require_manager_or_admin),
    db: Session = Depends(get_db),
) -> ManualResultOut:
    target_user = db.scalar(select(User).where(User.id == uuid.UUID(body.user_id), User.tenant_id == admin.tenant_id))
    if target_user is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Funcionário não encontrado")

    indicator = db.scalar(
        select(Indicator).where(Indicator.id == body.indicator_id, Indicator.tenant_id == admin.tenant_id)
    )
    if indicator is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Indicador não encontrado")

    attribute_value_id = uuid.UUID(body.attribute_value_id) if body.attribute_value_id else None

    existing = db.scalar(
        select(DailyResult).where(
            DailyResult.tenant_id == admin.tenant_id,
            DailyResult.user_id == target_user.id,
            DailyResult.indicator_id == body.indicator_id,
            DailyResult.attribute_value_id == attribute_value_id,
            DailyResult.date == body.date,
        )
    )
    if existing is not None:
        existing.original_result = body.original_result
        existing.original_goal = body.original_goal
        existing.source = "manual"
        row = existing
    else:
        row = DailyResult(
            tenant_id=admin.tenant_id,
            user_id=target_user.id,
            indicator_id=body.indicator_id,
            attribute_value_id=attribute_value_id,
            date=body.date,
            original_result=body.original_result,
            original_goal=body.original_goal,
            source="manual",
        )
        db.add(row)
    db.commit()
    db.refresh(row)

    tenant = db.get(Tenant, admin.tenant_id)
    invalidate_if_closed(db, tenant, target_user.id, body.date)

    return ManualResultOut(
        id=row.id,
        user_id=str(row.user_id),
        indicator_id=row.indicator_id,
        date=row.date,
        original_result=row.original_result,
        original_goal=row.original_goal,
    )
