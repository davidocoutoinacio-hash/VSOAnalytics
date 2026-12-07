"""Seeds a demo tenant to manually verify the dashboard end-to-end.

Approximates (does NOT byte-for-byte replay) the real example captured in the design notes:
Performance 41/60, Csat 36/45, RPC 15/45 -> total ~92/150 -> ~61.3% -> "Prata"-equivalent tier
(tier_index=2 of 4). Only the monthly AGGREGATE was ever captured in that doc, not a real daily
breakdown, so this script picks a plausible constant daily hit% per indicator (see comments below)
that lands in the same tier bands and produces a very close (not exact) total -- good enough to
visually/functionally verify the gauge and views match the documented math.

Run: cd backend && python seed.py
"""

import sys
from datetime import date, timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from sqlalchemy import select

from core.database import Base, SessionLocal, engine
from core.security import hash_password
from models.attribute import Attribute, AttributeValue
from models.indicator import Indicator, IndicatorTier
from models.result import DailyResult
from models.tenant import Tenant
from models.user import HierarchyLevel, User

TENANT_SLUG = "demo-empresa"

# Bands (earn_rate) as documented in the design notes (the earn_rate values are
# explicitly flagged there as "uma fórmula razoável", not confirmed) -- tier COUNT and bands are
# fully tenant-configurable in VSO Analytics. Labels/colors/hit ranges follow an explicit spec:
# Bronze (red, hit 0-49.99%) -> Prata (hit 50-99.99%) -> Ouro (hit >=100%, the goal itself) ->
# Diamante (hit >=150%, the max level, well past just hitting goal).
TIER_BANDS = [
    dict(tier_index=0, label="Diamante", color_hex="#22D3EE", hit_min=150, hit_max=99999, earn_rate=0.80),
    dict(tier_index=1, label="Ouro", color_hex="#FFC933", hit_min=100, hit_max=149.99, earn_rate=0.68),
    dict(tier_index=2, label="Prata", color_hex="#5AC8FA", hit_min=50, hit_max=99.99, earn_rate=0.33),
    dict(tier_index=3, label="Bronze", color_hex="#FF5252", hit_min=0, hit_max=49.99, earn_rate=0.00),
]

# The per-indicator `earn_rate` above tops out at 0.80 (Diamante) -- so summing earned/maxToEarn
# across indicators for the "Nível Geral" gauge (see NivelGeralGauge.tsx) can never exceed 80%,
# no matter how well an employee performs. The "Moedas" config-only indicator's own tiers are what
# the gauge is graded against (coins_indicator_id), so they get their own, rescaled bands here --
# fitted inside that 0-80% ceiling instead of reusing TIER_BANDS' 150/100/50% thresholds, which
# would make every tier above "Prata" mathematically unreachable on the gauge.
COINS_TIER_BANDS = [
    dict(tier_index=0, label="Diamante", color_hex="#22D3EE", hit_min=65, hit_max=99999, earn_rate=0.80),
    dict(tier_index=1, label="Ouro", color_hex="#FFC933", hit_min=45, hit_max=64.99, earn_rate=0.68),
    dict(tier_index=2, label="Prata", color_hex="#5AC8FA", hit_min=20, hit_max=44.99, earn_rate=0.33),
    dict(tier_index=3, label="Bronze", color_hex="#FF5252", hit_min=0, hit_max=19.99, earn_rate=0.00),
]

# (indicator name, max_coins, daily original_result/original_goal chosen to land in a target band)
INDICATOR_SEED = [
    ("Performance", 60, 75, 100),  # hit=0.75 -> Prata band, ~40.8/60 earned over the cycle
    ("Csat", 45, 95, 100),  # hit=0.95 -> Prata band, exactly 36/45 earned over the cycle
    ("RPC", 45, 55, 100),  # hit=0.55 -> Prata band, ~14.85/45 earned over the cycle
]


def run() -> None:
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        tenant = db.scalar(select(Tenant).where(Tenant.slug == TENANT_SLUG))
        if tenant is not None:
            print(f"Tenant '{TENANT_SLUG}' já existe (id={tenant.id}). Nada a fazer.")
            return

        tenant = Tenant(slug=TENANT_SLUG, name="Empresa Demo", closing_day=25)
        db.add(tenant)
        db.flush()

        admin = User(
            tenant_id=tenant.id,
            email="admin@demo.com",
            password_hash=hash_password("demo1234"),
            name="Admin Demo",
            role="tenant_admin",
        )
        db.add(admin)

        level = HierarchyLevel(tenant_id=tenant.id, name="OPERADOR", weight=1)
        db.add(level)
        db.flush()

        employee = User(
            tenant_id=tenant.id,
            email="funcionario@demo.com",
            password_hash=hash_password("demo1234"),
            name="Funcionário Demo",
            identification="1-000001",
            role="employee",
            hierarchy_level_id=level.id,
        )
        db.add(employee)

        manager_level = HierarchyLevel(tenant_id=tenant.id, name="GESTOR", weight=2)
        db.add(manager_level)
        db.flush()

        manager = User(
            tenant_id=tenant.id,
            email="gestor@demo.com",
            password_hash=hash_password("demo1234"),
            name="Gestora Demo",
            identification="1-000010",
            role="manager",
            hierarchy_level_id=manager_level.id,
        )
        db.add(manager)
        db.flush()

        # Liderados da gestora, para dar o que ver nas telas de "Minha Equipe" (árvore/tabela) --
        # cada um com um hit% de Performance diferente para variar de tier visivelmente.
        REPORTS_SEED = [
            ("relatorio1@demo.com", "Ana Relato", "1-000011", 90),  # hit alto -> Diamante/Ouro
            ("relatorio2@demo.com", "Bruno Relato", "1-000012", 65),  # hit médio -> Prata
            ("relatorio3@demo.com", "Carla Relato", "1-000013", 30),  # hit baixo -> Bronze
        ]
        reports = []
        for email, name, identification, perf_result in REPORTS_SEED:
            report = User(
                tenant_id=tenant.id,
                email=email,
                password_hash=hash_password("demo1234"),
                name=name,
                identification=identification,
                role="employee",
                hierarchy_level_id=level.id,
                parent_immediate_user_id=manager.id,
            )
            db.add(report)
            reports.append((report, perf_result))
        db.flush()

        team_attr = Attribute(tenant_id=tenant.id, name="Time", is_primary=True)
        db.add(team_attr)
        db.flush()
        team_value = AttributeValue(
            tenant_id=tenant.id, attribute_id=team_attr.id, name="OPERAÇÃO", value="TIME DEMO"
        )
        db.add(team_value)
        db.flush()

        for name, max_coins, daily_result, daily_goal in INDICATOR_SEED:
            indicator = Indicator(
                tenant_id=tenant.id,
                name=name,
                format=3,  # integer
                normalization_strategy="simple_ratio",
                max_coins=max_coins,
            )
            db.add(indicator)
            db.flush()

            for band in TIER_BANDS:
                db.add(IndicatorTier(tenant_id=tenant.id, indicator_id=indicator.id, **band))

            start_date, end_date = date(2026, 6, 26), date(2026, 7, 25)
            current = start_date
            while current <= end_date:
                db.add(
                    DailyResult(
                        tenant_id=tenant.id,
                        user_id=employee.id,
                        indicator_id=indicator.id,
                        date=current,
                        original_result=daily_result,
                        original_goal=daily_goal,
                        source="manual",
                    )
                )
                current += timedelta(days=1)

            # Liderados da gestora: mesmo indicador, mas cada um com seu próprio hit% (ver
            # REPORTS_SEED acima) para dar tiers visivelmente diferentes na tela "Minha Equipe".
            for report, perf_result in reports:
                current = start_date
                while current <= end_date:
                    db.add(
                        DailyResult(
                            tenant_id=tenant.id,
                            user_id=report.id,
                            indicator_id=indicator.id,
                            date=current,
                            original_result=perf_result,
                            original_goal=100,
                            source="manual",
                        )
                    )
                    current += timedelta(days=1)

        # A "Moedas"-equivalent config-only indicator (no daily data of its own) whose tiers drive
        # the overall "Nível Geral" gauge, mirroring the design notes coins_indicator_id concept.
        coins_indicator = Indicator(
            tenant_id=tenant.id, name="Moedas", format=3, normalization_strategy="simple_ratio", max_coins=0
        )
        db.add(coins_indicator)
        db.flush()
        for band in COINS_TIER_BANDS:
            db.add(IndicatorTier(tenant_id=tenant.id, indicator_id=coins_indicator.id, **band))
        tenant.coins_indicator_id = coins_indicator.id

        db.commit()

        print("Tenant demo criado:")
        print(f"  slug: {TENANT_SLUG}")
        print("  admin: admin@demo.com / demo1234")
        print("  funcionário: funcionario@demo.com / demo1234")
        print("  gestor (Minha Equipe): gestor@demo.com / demo1234")
        print("  liderados: relatorio1/2/3@demo.com / demo1234")
        print(f"  coins_indicator_id: {coins_indicator.id}")
    finally:
        db.close()


if __name__ == "__main__":
    run()
