from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from core.database import get_db
from core.deps import get_current_user, require_tenant_admin
from models.user import HierarchyLevel, User
from services import audit

router = APIRouter(prefix="/hierarchy-levels", tags=["hierarchy"])


class HierarchyLevelIn(BaseModel):
    name: str = Field(min_length=1)
    weight: int = 1


class HierarchyLevelOut(HierarchyLevelIn):
    id: int


@router.get("", response_model=list[HierarchyLevelOut])
def list_levels(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> list[HierarchyLevelOut]:
    rows = db.scalars(
        select(HierarchyLevel).where(HierarchyLevel.tenant_id == user.tenant_id).order_by(HierarchyLevel.weight)
    ).all()
    return [HierarchyLevelOut(id=r.id, name=r.name, weight=r.weight) for r in rows]


@router.post("", response_model=HierarchyLevelOut, status_code=status.HTTP_201_CREATED)
def create_level(
    body: HierarchyLevelIn, user: User = Depends(require_tenant_admin), db: Session = Depends(get_db)
) -> HierarchyLevelOut:
    existing = db.scalar(
        select(HierarchyLevel).where(HierarchyLevel.tenant_id == user.tenant_id, HierarchyLevel.name == body.name)
    )
    if existing is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, "Já existe um nível com esse nome")
    level = HierarchyLevel(tenant_id=user.tenant_id, **body.model_dump())
    db.add(level)
    db.commit()
    db.refresh(level)
    audit.log(db, user.tenant_id, user.id, "hierarchy_level.create", {"level_id": level.id, "name": level.name})
    return HierarchyLevelOut(id=level.id, name=level.name, weight=level.weight)


@router.delete("/{level_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_level(
    level_id: int, user: User = Depends(require_tenant_admin), db: Session = Depends(get_db)
) -> None:
    level = db.scalar(
        select(HierarchyLevel).where(HierarchyLevel.id == level_id, HierarchyLevel.tenant_id == user.tenant_id)
    )
    if level is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Nível não encontrado")
    db.delete(level)
    db.commit()
    audit.log(db, user.tenant_id, user.id, "hierarchy_level.delete", {"level_id": level_id})
