"""Current-cycle -> Redis (short TTL), closed-cycle -> permanent Postgres snapshot.

Generalizes a closed-period caching pattern already used elsewhere in the org for a similar
"current period is volatile, past periods never change" workload. Own Redis client + fail-open
try/except, per this codebase's per-service caching convention (see the design notes + PLAN.md).
"""

import copy
import json
from datetime import date
from uuid import UUID

import redis as redis_lib
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from core.config import get_settings
from models.cycle import CycleSnapshot
from models.tenant import Tenant
from services.calculation import compute_monthly_result, cycle_for_date, cycle_range

settings = get_settings()
_redis = redis_lib.from_url(settings.redis_url)

KPI_CACHE_TTL_CURRENT = 3600  # 1h, open/current cycle


def _redis_key(tenant_id, user_id, attribute_value_id: str, year: int, month: int) -> str:
    return f"vora:kpi:{tenant_id}:{user_id}:{attribute_value_id}:{year}:{month}"


def _is_closed(end_date: date) -> bool:
    return end_date < date.today()


def get_monthly_result(
    db: Session,
    tenant: Tenant,
    user_id,
    year: int,
    month: int,
    attribute_value_id: str | None = None,
    show_days: bool = False,
    refresh: bool = False,
) -> tuple[dict, bool]:
    """Returns (payload, was_cached). `payload` always has the doc07 §1.2 contract shape; `days`
    is stripped out of each indicator entry when show_days is False (computed either way -- it's
    cheap once the daily rows are loaded, and keeping one cache shape avoids a cache-key dimension
    per show_days value)."""

    attr_key = attribute_value_id or "all"
    start_date, end_date = cycle_range(tenant.closing_day, year, month)
    closed = _is_closed(end_date)

    cached_payload = None
    was_cached = False

    if not refresh:
        if closed:
            snapshot = db.scalar(
                select(CycleSnapshot).where(
                    CycleSnapshot.tenant_id == tenant.id,
                    CycleSnapshot.user_id == user_id,
                    CycleSnapshot.attribute_value_id == attr_key,
                    CycleSnapshot.cycle_year == year,
                    CycleSnapshot.cycle_month == month,
                )
            )
            if snapshot is not None:
                cached_payload = snapshot.payload_json
                was_cached = True
        else:
            try:
                raw = _redis.get(_redis_key(tenant.id, user_id, attr_key, year, month))
                if raw:
                    cached_payload = json.loads(raw)
                    was_cached = True
            except redis_lib.RedisError:
                pass

    if cached_payload is None:
        cached_payload = compute_monthly_result(
            db,
            tenant_id=tenant.id,
            closing_day=tenant.closing_day,
            user_id=user_id,
            year=year,
            month=month,
            attribute_value_id=attribute_value_id,
        )
        if closed:
            _store_snapshot(db, tenant, user_id, attr_key, year, month, start_date, end_date, cached_payload)
        else:
            try:
                _redis.setex(
                    _redis_key(tenant.id, user_id, attr_key, year, month),
                    KPI_CACHE_TTL_CURRENT,
                    json.dumps(cached_payload),
                )
            except redis_lib.RedisError:
                pass

    payload = copy.deepcopy(cached_payload)
    if not show_days:
        for entry in payload["data"]["results"]:
            entry.pop("days", None)

    return payload, was_cached


def _store_snapshot(
    db: Session,
    tenant: Tenant,
    user_id,
    attr_key: str,
    year: int,
    month: int,
    start_date: date,
    end_date: date,
    payload: dict,
) -> None:
    existing = db.scalar(
        select(CycleSnapshot).where(
            CycleSnapshot.tenant_id == tenant.id,
            CycleSnapshot.user_id == user_id,
            CycleSnapshot.attribute_value_id == attr_key,
            CycleSnapshot.cycle_year == year,
            CycleSnapshot.cycle_month == month,
        )
    )
    if existing is not None:
        existing.payload_json = payload
    else:
        db.add(
            CycleSnapshot(
                tenant_id=tenant.id,
                user_id=user_id,
                attribute_value_id=attr_key,
                cycle_year=year,
                cycle_month=month,
                start_date=start_date,
                end_date=end_date,
                payload_json=payload,
            )
        )
    db.commit()


def invalidate_if_closed(db: Session, tenant: Tenant, user_id: UUID, as_of_date: date) -> None:
    """Call after any daily_results write. If that date falls inside a cycle that was already
    snapshotted as closed, delete the snapshot (all attribute-filter variants) so it recomputes
    fresh on next read -- correction/late-arriving data must not be silently ignored."""
    year, month = cycle_for_date(tenant.closing_day, as_of_date)
    db.execute(
        delete(CycleSnapshot).where(
            CycleSnapshot.tenant_id == tenant.id,
            CycleSnapshot.user_id == user_id,
            CycleSnapshot.cycle_year == year,
            CycleSnapshot.cycle_month == month,
        )
    )
    db.commit()

    # Also clear the Redis entry in case the cycle is (still, or now) considered open.
    try:
        for key in _redis.scan_iter(match=f"vora:kpi:{tenant.id}:{user_id}:*:{year}:{month}"):
            _redis.delete(key)
    except redis_lib.RedisError:
        pass
