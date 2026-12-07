"""Generates richer, organic-looking mock data on top of the `demo-empresa` tenant created by
seed.py: multiple employees with distinct performance profiles and day-to-day variation (instead
of seed.py's flat constant values), plus a backfilled CLOSED previous cycle for the main demo
employee so cycle navigation has something to show. Purely for visual/manual verification --
not part of the test suite.

Run: cd backend && python seed_mock_data.py (safe to re-run, upserts by date).
"""

import random
import sys
from datetime import date, timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from sqlalchemy import select

from core.database import SessionLocal
from core.security import hash_password
from models.indicator import Indicator
from models.result import DailyResult
from models.tenant import Tenant
from models.user import User
from services.cycle_cache import invalidate_if_closed

random.seed(42)

TENANT_SLUG = "demo-empresa"
# Kept in sync with "today" so the seeded data always lands in the app's actual current cycle
# (closing_day=25 -- see cycle_for_date in services/calculation.py) instead of drifting into the
# previous cycle as real time passes.
CURRENT_CYCLE = (date(2026, 7, 26), date(2026, 8, 25))
PREVIOUS_CYCLE = (date(2026, 6, 26), date(2026, 7, 25))

INDICATOR_MAX = {"Performance": 60, "Csat": 45, "RPC": 45}

# (email, name, identification, {indicator: (hit_low, hit_high, trending)})
PROFILES = [
    (
        "funcionario@demo.com", "Funcionário Demo", "1-000001",
        {"Performance": (0.55, 0.90, True), "Csat": (0.60, 0.92, True), "RPC": (0.45, 0.80, True)},
    ),
    (
        # Every indicator lands comfortably in its own Diamante band (aggregate hit >=150%) so
        # each shows a clear tier badge, and -- since Diamante is every indicator's own top
        # earn_rate -- her summed earned/maxToEarn also maxes out, landing "Nível geral" in
        # Diamante too (see COINS_TIER_BANDS in seed.py for why that gauge needed its own rescaled
        # thresholds instead of reusing the 150/100/50% bands here).
        "ana@demo.com", "Ana Ferreira", "1-000002",
        {"Performance": (1.55, 1.85, False), "Csat": (1.55, 1.85, False), "RPC": (1.55, 1.85, False)},
    ),
    (
        "bruno@demo.com", "Bruno Alves", "1-000003",
        {"Performance": (0.30, 0.58, False), "Csat": (0.35, 0.62, False), "RPC": (0.28, 0.55, False)},
    ),
    (
        "carla@demo.com", "Carla Souza", "1-000004",
        {"Performance": (0.62, 0.86, False), "Csat": (0.68, 0.89, False), "RPC": (0.58, 0.83, False)},
    ),
]


def daterange(start: date, end: date):
    current = start
    while current <= end:
        yield current
        current += timedelta(days=1)


def hit_for_day(day_index: int, total_days: int, low: float, high: float, trending: bool) -> float:
    """`trending=True` ramps linearly from `low` (day 0) to `high` (last day) with small noise --
    used for the "improving over the cycle" persona. Otherwise a flat random walk within the
    band, for personas whose performance doesn't have a clear trend."""
    if trending:
        progress = day_index / max(total_days - 1, 1)
        base = low + (high - low) * progress
    else:
        base = random.uniform(low, high)
    noise = random.uniform(-0.04, 0.04)
    return max(0.05, min(2.0, base + noise))


def upsert_day(db, tenant_id, user_id, indicator_id, day, hit):
    original_goal = 100.0
    original_result = round(hit * original_goal, 1)
    existing = db.scalar(
        select(DailyResult).where(
            DailyResult.tenant_id == tenant_id,
            DailyResult.user_id == user_id,
            DailyResult.indicator_id == indicator_id,
            DailyResult.attribute_value_id.is_(None),
            DailyResult.date == day,
        )
    )
    if existing:
        existing.original_result = original_result
        existing.original_goal = original_goal
        existing.source = "manual"
    else:
        db.add(
            DailyResult(
                tenant_id=tenant_id,
                user_id=user_id,
                indicator_id=indicator_id,
                date=day,
                original_result=original_result,
                original_goal=original_goal,
                source="manual",
            )
        )


def run() -> None:
    db = SessionLocal()
    try:
        tenant = db.scalar(select(Tenant).where(Tenant.slug == TENANT_SLUG))
        if tenant is None:
            print(f"Tenant '{TENANT_SLUG}' não existe -- rode seed.py primeiro.")
            return

        indicators = {
            ind.name: ind
            for ind in db.scalars(
                select(Indicator).where(Indicator.tenant_id == tenant.id, Indicator.name.in_(INDICATOR_MAX.keys()))
            ).all()
        }

        for email, name, identification, profile in PROFILES:
            user = db.scalar(select(User).where(User.tenant_id == tenant.id, User.email == email))
            if user is None:
                user = User(
                    tenant_id=tenant.id,
                    email=email,
                    password_hash=hash_password("demo1234"),
                    name=name,
                    identification=identification,
                    role="employee",
                )
                db.add(user)
                db.flush()
                print(f"Criado funcionário {name} ({email})")

            days = list(daterange(*CURRENT_CYCLE))
            for indicator_name, (low, high, trending) in profile.items():
                indicator = indicators.get(indicator_name)
                if indicator is None:
                    continue
                for i, day in enumerate(days):
                    hit = hit_for_day(i, len(days), low, high, trending)
                    upsert_day(db, tenant.id, user.id, indicator.id, day, hit)

            # Backfill the previous CLOSED cycle only for the main demo account, so cycle
            # navigation (the "<" button) has a different, already-closed month to show.
            if email == "funcionario@demo.com":
                prev_days = list(daterange(*PREVIOUS_CYCLE))
                for indicator_name, (low, high, _trending) in profile.items():
                    indicator = indicators.get(indicator_name)
                    if indicator is None:
                        continue
                    for day in prev_days:
                        hit = random.uniform(max(0.05, low - 0.15), max(low, high - 0.15))
                        upsert_day(db, tenant.id, user.id, indicator.id, day, hit)

        db.commit()

        # Force-refresh any cached (Redis current-cycle / Postgres closed-cycle snapshot) results
        # so the newly generated data shows up immediately instead of behind stale TTL'd cache.
        for email, *_ in PROFILES:
            user = db.scalar(select(User).where(User.tenant_id == tenant.id, User.email == email))
            if user is None:
                continue
            invalidate_if_closed(db, tenant, user.id, CURRENT_CYCLE[0])
            invalidate_if_closed(db, tenant, user.id, PREVIOUS_CYCLE[0])

        print("Dados mockados gerados/atualizados com sucesso.")
        print("Contas: funcionario@demo.com, ana@demo.com, bruno@demo.com, carla@demo.com (senha: demo1234)")
    finally:
        db.close()


if __name__ == "__main__":
    run()
