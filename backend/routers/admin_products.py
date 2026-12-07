import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from core.database import get_db
from core.deps import require_tenant_admin
from models.marketplace import Product
from models.user import User
from services import audit

router = APIRouter(prefix="/admin/products", tags=["marketplace"])


class ProductIn(BaseModel):
    name: str = Field(min_length=1)
    description: str | None = None
    image_url: str | None = None
    price_coins: int = Field(gt=0)
    product_type: str = "fisico"
    stock: int | None = None
    featured: bool = False
    active: bool = True


class ProductOut(ProductIn):
    id: str


def _to_out(p: Product) -> ProductOut:
    return ProductOut(
        id=str(p.id),
        name=p.name,
        description=p.description,
        image_url=p.image_url,
        price_coins=p.price_coins,
        product_type=p.product_type,
        stock=p.stock,
        featured=p.featured,
        active=p.active,
    )


@router.get("", response_model=list[ProductOut])
def list_products(admin: User = Depends(require_tenant_admin), db: Session = Depends(get_db)) -> list[ProductOut]:
    rows = db.scalars(select(Product).where(Product.tenant_id == admin.tenant_id).order_by(Product.name)).all()
    return [_to_out(p) for p in rows]


@router.post("", response_model=ProductOut, status_code=status.HTTP_201_CREATED)
def create_product(
    body: ProductIn, admin: User = Depends(require_tenant_admin), db: Session = Depends(get_db)
) -> ProductOut:
    product = Product(tenant_id=admin.tenant_id, **body.model_dump())
    db.add(product)
    db.commit()
    db.refresh(product)
    audit.log(db, admin.tenant_id, admin.id, "product.create", {"product_id": str(product.id), "name": product.name})
    return _to_out(product)


@router.put("/{product_id}", response_model=ProductOut)
def update_product(
    product_id: str, body: ProductIn, admin: User = Depends(require_tenant_admin), db: Session = Depends(get_db)
) -> ProductOut:
    product = db.scalar(
        select(Product).where(Product.id == uuid.UUID(product_id), Product.tenant_id == admin.tenant_id)
    )
    if product is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Produto não encontrado")
    for field, value in body.model_dump().items():
        setattr(product, field, value)
    db.commit()
    db.refresh(product)
    audit.log(db, admin.tenant_id, admin.id, "product.update", {"product_id": product_id})
    return _to_out(product)


@router.delete("/{product_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_product(
    product_id: str, admin: User = Depends(require_tenant_admin), db: Session = Depends(get_db)
) -> None:
    product = db.scalar(
        select(Product).where(Product.id == uuid.UUID(product_id), Product.tenant_id == admin.tenant_id)
    )
    if product is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Produto não encontrado")
    db.delete(product)
    db.commit()
    audit.log(db, admin.tenant_id, admin.id, "product.delete", {"product_id": product_id})
