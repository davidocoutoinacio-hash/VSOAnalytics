import uuid
from datetime import datetime

from sqlalchemy import ForeignKey
from sqlalchemy.dialects.postgresql import UUID as PGUUID
from sqlalchemy.orm import Mapped, mapped_column
from sqlalchemy.sql import func

from core.database import Base, TenantScopedMixin

PRODUCT_TYPES = ("fisico", "experiencia", "rifa")
ORDER_STATUSES = ("em_andamento", "concluido", "cancelado")


class Product(Base, TenantScopedMixin):
    __tablename__ = "products"

    id: Mapped[uuid.UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name: Mapped[str]
    description: Mapped[str | None]
    image_url: Mapped[str | None]
    price_coins: Mapped[int]
    product_type: Mapped[str] = mapped_column(default="fisico")
    stock: Mapped[int | None]  # null = unlimited
    featured: Mapped[bool] = mapped_column(default=False)
    active: Mapped[bool] = mapped_column(default=True)
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())


class Favorite(Base, TenantScopedMixin):
    __tablename__ = "favorites"

    user_id: Mapped[uuid.UUID] = mapped_column(PGUUID(as_uuid=True), ForeignKey("users.id"), primary_key=True)
    product_id: Mapped[uuid.UUID] = mapped_column(PGUUID(as_uuid=True), ForeignKey("products.id"), primary_key=True)
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())


class Order(Base, TenantScopedMixin):
    __tablename__ = "orders"

    id: Mapped[uuid.UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(PGUUID(as_uuid=True), ForeignKey("users.id"))
    status: Mapped[str] = mapped_column(default="concluido")
    total_coins: Mapped[int]
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())
    completed_at: Mapped[datetime | None]


class OrderItem(Base, TenantScopedMixin):
    __tablename__ = "order_items"

    id: Mapped[int] = mapped_column(primary_key=True)
    order_id: Mapped[uuid.UUID] = mapped_column(PGUUID(as_uuid=True), ForeignKey("orders.id"))
    product_id: Mapped[uuid.UUID | None] = mapped_column(PGUUID(as_uuid=True), ForeignKey("products.id"))
    product_name: Mapped[str]  # snapshot, survives product deletion
    price_coins: Mapped[int]  # snapshot
    quantity: Mapped[int] = mapped_column(default=1)
