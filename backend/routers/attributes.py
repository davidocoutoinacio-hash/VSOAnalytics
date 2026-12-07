from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from core.database import get_db
from core.deps import get_current_user, require_tenant_admin
from models.attribute import Attribute, AttributeValue
from models.user import User
from services import audit

router = APIRouter(prefix="/attributes", tags=["attributes"])


class AttributeIn(BaseModel):
    name: str = Field(min_length=1)
    is_primary: bool = False


class AttributeOut(AttributeIn):
    id: int


class AttributeValueIn(BaseModel):
    name: str = Field(min_length=1)
    value: str = Field(min_length=1)
    active: bool = True


class AttributeValueOut(AttributeValueIn):
    id: str
    attribute_id: int


@router.get("", response_model=list[AttributeOut])
def list_attributes(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> list[AttributeOut]:
    rows = db.scalars(select(Attribute).where(Attribute.tenant_id == user.tenant_id)).all()
    return [AttributeOut(id=r.id, name=r.name, is_primary=r.is_primary) for r in rows]


@router.post("", response_model=AttributeOut, status_code=status.HTTP_201_CREATED)
def create_attribute(
    body: AttributeIn, user: User = Depends(require_tenant_admin), db: Session = Depends(get_db)
) -> AttributeOut:
    attr = Attribute(tenant_id=user.tenant_id, **body.model_dump())
    db.add(attr)
    db.commit()
    db.refresh(attr)
    audit.log(db, user.tenant_id, user.id, "attribute.create", {"attribute_id": attr.id, "name": attr.name})
    return AttributeOut(id=attr.id, name=attr.name, is_primary=attr.is_primary)


@router.get("/{attribute_id}/values", response_model=list[AttributeValueOut])
def list_values(
    attribute_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> list[AttributeValueOut]:
    rows = db.scalars(
        select(AttributeValue).where(
            AttributeValue.attribute_id == attribute_id, AttributeValue.tenant_id == user.tenant_id
        )
    ).all()
    return [
        AttributeValueOut(id=str(r.id), attribute_id=r.attribute_id, name=r.name, value=r.value, active=r.active)
        for r in rows
    ]


@router.post("/{attribute_id}/values", response_model=AttributeValueOut, status_code=status.HTTP_201_CREATED)
def create_value(
    attribute_id: int,
    body: AttributeValueIn,
    user: User = Depends(require_tenant_admin),
    db: Session = Depends(get_db),
) -> AttributeValueOut:
    attr = db.scalar(
        select(Attribute).where(Attribute.id == attribute_id, Attribute.tenant_id == user.tenant_id)
    )
    if attr is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Atributo não encontrado")
    val = AttributeValue(tenant_id=user.tenant_id, attribute_id=attribute_id, **body.model_dump())
    db.add(val)
    db.commit()
    db.refresh(val)
    audit.log(db, user.tenant_id, user.id, "attribute_value.create", {"attribute_id": attribute_id, "value_id": str(val.id)})
    return AttributeValueOut(id=str(val.id), attribute_id=val.attribute_id, name=val.name, value=val.value, active=val.active)
