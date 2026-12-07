from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from models.marketplace import Order, OrderItem, Product
from models.notification import Notification
from services.wallet import current_balance


class InsufficientBalance(Exception):
    pass


class ProductUnavailable(Exception):
    pass


def checkout(db: Session, tenant_id, user_id, items: list[tuple[str, int]]) -> Order:
    """`items` is a list of (product_id_str, quantity). Orders complete instantly (no real
    fulfillment backend exists), each item generates a "delivered" notification matching the
    original design's wording, mirroring the fact that in the design mockups every
    order shown was already in 'Pedidos finalizados' (never 'em andamento')."""
    products: dict[str, Product] = {}
    total = 0
    for product_id, quantity in items:
        product = db.get(Product, product_id)
        if product is None or product.tenant_id != tenant_id or not product.active:
            raise ProductUnavailable(f"Produto {product_id} indisponível")
        if product.stock is not None and product.stock < quantity:
            raise ProductUnavailable(f"Estoque insuficiente para {product.name}")
        products[product_id] = product
        total += product.price_coins * quantity

    if current_balance(db, tenant_id, user_id) < total:
        raise InsufficientBalance("Saldo de moedas insuficiente")

    now = datetime.now(timezone.utc)
    order = Order(tenant_id=tenant_id, user_id=user_id, status="concluido", total_coins=total, completed_at=now)
    db.add(order)
    db.flush()

    for product_id, quantity in items:
        product = products[product_id]
        db.add(
            OrderItem(
                tenant_id=tenant_id,
                order_id=order.id,
                product_id=product.id,
                product_name=product.name,
                price_coins=product.price_coins,
                quantity=quantity,
            )
        )
        if product.stock is not None:
            product.stock -= quantity

        db.add(
            Notification(
                tenant_id=tenant_id,
                user_id=user_id,
                category="central_trocas",
                title="Loja de Recompensas",
                message=(
                    f"O status do seu pedido {product.name.upper()} foi alterado para "
                    f"entregue em {now.strftime('%-d/%-m/%Y')}"
                ),
            )
        )

    db.commit()
    db.refresh(order)
    return order
