from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from core.database import get_db
from core.deps import get_current_user, require_tenant_admin
from models.content import GuideItem
from models.user import User
from services import audit

router = APIRouter(prefix="/guide", tags=["content"])


class GuideItemIn(BaseModel):
    title: str = Field(min_length=1)
    category: str = "geral"
    content: str = Field(min_length=1)


class GuideItemOut(GuideItemIn):
    id: int
    created_at: str


def _to_out(g: GuideItem) -> GuideItemOut:
    return GuideItemOut(id=g.id, title=g.title, category=g.category, content=g.content, created_at=g.created_at.isoformat())


@router.get("", response_model=list[GuideItemOut])
def list_guide_items(
    category: str | None = Query(default=None),
    search: str | None = Query(default=None),
    sort: str = Query(default="recent"),  # recent | oldest | az | za
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[GuideItemOut]:
    query = select(GuideItem).where(GuideItem.tenant_id == user.tenant_id)
    if category:
        query = query.where(GuideItem.category == category)
    if search:
        query = query.where(GuideItem.title.ilike(f"%{search}%"))

    order_map = {
        "recent": GuideItem.created_at.desc(),
        "oldest": GuideItem.created_at.asc(),
        "az": GuideItem.title.asc(),
        "za": GuideItem.title.desc(),
    }
    rows = db.scalars(query.order_by(order_map.get(sort, GuideItem.created_at.desc()))).all()
    return [_to_out(g) for g in rows]


@router.get("/categories", response_model=list[str])
def list_categories(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> list[str]:
    rows = db.scalars(
        select(GuideItem.category).where(GuideItem.tenant_id == user.tenant_id).distinct()
    ).all()
    return list(rows)


@router.post("", response_model=GuideItemOut, status_code=status.HTTP_201_CREATED)
def create_guide_item(
    body: GuideItemIn, admin: User = Depends(require_tenant_admin), db: Session = Depends(get_db)
) -> GuideItemOut:
    item = GuideItem(tenant_id=admin.tenant_id, created_by_user_id=admin.id, **body.model_dump())
    db.add(item)
    db.commit()
    db.refresh(item)
    audit.log(db, admin.tenant_id, admin.id, "guide.create", {"item_id": item.id, "title": item.title})
    return _to_out(item)


@router.delete("/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_guide_item(
    item_id: int, admin: User = Depends(require_tenant_admin), db: Session = Depends(get_db)
) -> None:
    item = db.scalar(select(GuideItem).where(GuideItem.id == item_id, GuideItem.tenant_id == admin.tenant_id))
    if item is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Conteúdo não encontrado")
    db.delete(item)
    db.commit()
    audit.log(db, admin.tenant_id, admin.id, "guide.delete", {"item_id": item_id})
