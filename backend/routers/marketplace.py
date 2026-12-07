import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from core.database import get_db
from core.deps import get_current_user
from models.marketplace import Favorite, Order, OrderItem, Product
from models.user import User
from services.marketplace import InsufficientBalance, ProductUnavailable, checkout

router = APIRouter(prefix="/market", tags=["marketplace"])


class ProductOut(BaseModel):
    id: str
    name: str
    description: str | None
    image_url: str | None
    price_coins: int
    product_type: str
    stock: int | None
    featured: bool
    is_favorite: bool = False


def _to_out(p: Product, favorite_ids: set[str]) -> ProductOut:
    return ProductOut(
        id=str(p.id),
        name=p.name,
        description=p.description,
        image_url=p.image_url,
        price_coins=p.price_coins,
        product_type=p.product_type,
        stock=p.stock,
        featured=p.featured,
        is_favorite=str(p.id) in favorite_ids,
    )


@router.get("/products", response_model=list[ProductOut])
def list_products(
    product_type: str | None = None,
    search: str | None = None,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[ProductOut]:
    query = select(Product).where(Product.tenant_id == user.tenant_id, Product.active.is_(True))
    if product_type:
        query = query.where(Product.product_type == product_type)
    if search:
        query = query.where(Product.name.ilike(f"%{search}%"))
    products = db.scalars(query.order_by(Product.featured.desc(), Product.name)).all()

    favorite_ids = {
        str(f.product_id)
        for f in db.scalars(select(Favorite).where(Favorite.tenant_id == user.tenant_id, Favorite.user_id == user.id))
    }
    return [_to_out(p, favorite_ids) for p in products]


@router.get("/favorites", response_model=list[ProductOut])
def list_favorites(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> list[ProductOut]:
    favorite_ids_rows = db.scalars(
        select(Favorite).where(Favorite.tenant_id == user.tenant_id, Favorite.user_id == user.id)
    ).all()
    favorite_ids = {str(f.product_id) for f in favorite_ids_rows}
    if not favorite_ids:
        return []
    products = db.scalars(
        select(Product).where(Product.tenant_id == user.tenant_id, Product.id.in_([f.product_id for f in favorite_ids_rows]))
    ).all()
    return [_to_out(p, favorite_ids) for p in products]


@router.post("/favorites/{product_id}", status_code=status.HTTP_204_NO_CONTENT)
def add_favorite(product_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> None:
    existing = db.scalar(
        select(Favorite).where(
            Favorite.tenant_id == user.tenant_id, Favorite.user_id == user.id, Favorite.product_id == uuid.UUID(product_id)
        )
    )
    if existing is None:
        db.add(Favorite(tenant_id=user.tenant_id, user_id=user.id, product_id=uuid.UUID(product_id)))
        db.commit()


@router.delete("/favorites/{product_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_favorite(product_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> None:
    existing = db.scalar(
        select(Favorite).where(
            Favorite.tenant_id == user.tenant_id, Favorite.user_id == user.id, Favorite.product_id == uuid.UUID(product_id)
        )
    )
    if existing is not None:
        db.delete(existing)
        db.commit()


class CheckoutItem(BaseModel):
    product_id: str
    quantity: int = 1


class OrderOut(BaseModel):
    id: str
    status: str
    total_coins: int
    created_at: str
    completed_at: str | None
    items: list[dict]


@router.post("/checkout", response_model=OrderOut, status_code=status.HTTP_201_CREATED)
def checkout_cart(
    body: list[CheckoutItem], user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> OrderOut:
    if not body:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Sacola vazia")
    try:
        order = checkout(db, user.tenant_id, user.id, [(i.product_id, i.quantity) for i in body])
    except InsufficientBalance as exc:
        raise HTTPException(status.HTTP_402_PAYMENT_REQUIRED, str(exc)) from exc
    except ProductUnavailable as exc:
        raise HTTPException(status.HTTP_409_CONFLICT, str(exc)) from exc

    items = db.scalars(select(OrderItem).where(OrderItem.order_id == order.id)).all()
    return OrderOut(
        id=str(order.id),
        status=order.status,
        total_coins=order.total_coins,
        created_at=order.created_at.isoformat(),
        completed_at=order.completed_at.isoformat() if order.completed_at else None,
        items=[{"product_name": i.product_name, "price_coins": i.price_coins, "quantity": i.quantity} for i in items],
    )


@router.get("/orders", response_model=list[OrderOut])
def list_orders(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> list[OrderOut]:
    orders = db.scalars(
        select(Order).where(Order.tenant_id == user.tenant_id, Order.user_id == user.id).order_by(Order.created_at.desc())
    ).all()
    result = []
    for order in orders:
        items = db.scalars(select(OrderItem).where(OrderItem.order_id == order.id)).all()
        result.append(
            OrderOut(
                id=str(order.id),
                status=order.status,
                total_coins=order.total_coins,
                created_at=order.created_at.isoformat(),
                completed_at=order.completed_at.isoformat() if order.completed_at else None,
                items=[{"product_name": i.product_name, "price_coins": i.price_coins, "quantity": i.quantity} for i in items],
            )
        )
    return result
