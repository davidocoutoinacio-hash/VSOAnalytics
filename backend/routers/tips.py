from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from core.database import get_db
from core.deps import get_current_user
from models.indicator import Indicator
from models.content import Tip
from models.user import User

router = APIRouter(prefix="/tips", tags=["content"])


class TipIn(BaseModel):
    title: str = Field(min_length=1)
    content: str = Field(min_length=1)
    indicator_id: int | None = None


class TipOut(BaseModel):
    id: int
    title: str
    content: str
    indicator_id: int | None
    indicator_name: str | None
    created_by_name: str
    created_at: str


@router.get("", response_model=list[TipOut])
def list_tips(
    indicator_id: int | None = Query(default=None),
    search: str | None = Query(default=None),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[TipOut]:
    query = (
        select(Tip, Indicator.name, User.name)
        .join(Indicator, Indicator.id == Tip.indicator_id, isouter=True)
        .join(User, User.id == Tip.created_by_user_id)
        .where(Tip.tenant_id == user.tenant_id)
    )
    if indicator_id:
        query = query.where(Tip.indicator_id == indicator_id)
    if search:
        query = query.where(Tip.title.ilike(f"%{search}%"))
    rows = db.execute(query.order_by(Tip.created_at.desc())).all()
    return [
        TipOut(
            id=tip.id, title=tip.title, content=tip.content, indicator_id=tip.indicator_id,
            indicator_name=indicator_name, created_by_name=creator_name, created_at=tip.created_at.isoformat(),
        )
        for tip, indicator_name, creator_name in rows
    ]


@router.post("", response_model=TipOut, status_code=status.HTTP_201_CREATED)
def create_tip(body: TipIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> TipOut:
    if body.indicator_id is not None:
        indicator = db.scalar(
            select(Indicator).where(Indicator.id == body.indicator_id, Indicator.tenant_id == user.tenant_id)
        )
        if indicator is None:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Indicador não encontrado")

    tip = Tip(tenant_id=user.tenant_id, created_by_user_id=user.id, **body.model_dump())
    db.add(tip)
    db.commit()
    db.refresh(tip)

    indicator_name = None
    if tip.indicator_id:
        indicator_name = db.scalar(select(Indicator.name).where(Indicator.id == tip.indicator_id))

    return TipOut(
        id=tip.id, title=tip.title, content=tip.content, indicator_id=tip.indicator_id,
        indicator_name=indicator_name, created_by_name=user.name, created_at=tip.created_at.isoformat(),
    )
