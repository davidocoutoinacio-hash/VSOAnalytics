"""Coin wallet/ledger, derived from existing sources of truth instead of its own transaction
table: credits come from DailyResult.earned (already computed by services/calculation.py),
debits come from completed Orders. This avoids a redundant ledger that could drift from the real
earned/spent numbers."""

from datetime import date
from calendar import monthrange

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from models.indicator import Indicator
from models.marketplace import Order, OrderItem
from models.result import DailyResult


def current_balance(db: Session, tenant_id, user_id) -> int:
    earned = db.scalar(
        select(func.coalesce(func.sum(DailyResult.earned), 0)).where(
            DailyResult.tenant_id == tenant_id, DailyResult.user_id == user_id
        )
    )
    spent = db.scalar(
        select(func.coalesce(func.sum(Order.total_coins), 0)).where(
            Order.tenant_id == tenant_id, Order.user_id == user_id, Order.status == "concluido"
        )
    )
    return round(float(earned) - float(spent))


def _balance_before(db: Session, tenant_id, user_id, before: date) -> int:
    earned = db.scalar(
        select(func.coalesce(func.sum(DailyResult.earned), 0)).where(
            DailyResult.tenant_id == tenant_id, DailyResult.user_id == user_id, DailyResult.date < before
        )
    )
    spent = db.scalar(
        select(func.coalesce(func.sum(Order.total_coins), 0)).where(
            Order.tenant_id == tenant_id,
            Order.user_id == user_id,
            Order.status == "concluido",
            func.date(Order.completed_at) < before,
        )
    )
    return round(float(earned) - float(spent))


def ledger_for_month(db: Session, tenant_id, user_id, year: int, month: int) -> dict:
    start = date(year, month, 1)
    end = date(year, month, monthrange(year, month)[1])

    entries = []

    daily_rows = db.execute(
        select(DailyResult, Indicator.name)
        .join(Indicator, Indicator.id == DailyResult.indicator_id)
        .where(
            DailyResult.tenant_id == tenant_id,
            DailyResult.user_id == user_id,
            DailyResult.date >= start,
            DailyResult.date <= end,
            DailyResult.earned > 0,
        )
    ).all()
    for row, indicator_name in daily_rows:
        entries.append(
            {
                "date": row.date.isoformat(),
                "description": f"{indicator_name} - {row.date.isoformat()}",
                "amount": round(row.earned),
            }
        )

    order_rows = db.execute(
        select(OrderItem, Order.completed_at)
        .join(Order, Order.id == OrderItem.order_id)
        .where(
            Order.tenant_id == tenant_id,
            Order.user_id == user_id,
            Order.status == "concluido",
            func.date(Order.completed_at) >= start,
            func.date(Order.completed_at) <= end,
        )
    ).all()
    for item, completed_at in order_rows:
        entries.append(
            {
                "date": completed_at.date().isoformat(),
                "description": item.product_name,
                "amount": -item.price_coins * item.quantity,
            }
        )

    entries.sort(key=lambda e: e["date"], reverse=True)

    return {
        "saldo_inicial": _balance_before(db, tenant_id, user_id, start),
        "entries": entries,
        "saldo_disponivel": current_balance(db, tenant_id, user_id),
    }
