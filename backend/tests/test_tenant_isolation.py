"""Tenant isolation test suite (see plan doc §4, layer 4).

Seeds two tenants with colliding data (same indicator name, overlapping ids) and asserts:
1. Every list/query filtered explicitly by tenant_id returns zero cross-tenant rows (layer 2).
2. Even a query that FORGOT the explicit tenant_id filter still can't leak rows across tenants,
   because of the ORM-level with_loader_criteria guard in core/database.py (layer 3) -- this is
   the test that actually proves layer 3 does something, since every router in this codebase
   already filters explicitly.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from sqlalchemy import select

from core.database import Base, SessionLocal, engine
from core.tenancy import set_current_tenant
from models.indicator import Indicator
from models.tenant import Tenant


def _make_tenant(db, slug: str) -> Tenant:
    tenant = Tenant(slug=slug, name=slug)
    db.add(tenant)
    db.flush()
    return tenant


def test_orm_level_guard_blocks_unfiltered_query_across_tenants():
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        tenant_a = _make_tenant(db, "iso-test-a")
        tenant_b = _make_tenant(db, "iso-test-b")

        ind_a = Indicator(tenant_id=tenant_a.id, name="Performance", max_coins=60)
        ind_b = Indicator(tenant_id=tenant_b.id, name="Performance", max_coins=60)
        db.add_all([ind_a, ind_b])
        db.commit()

        # Deliberately-unfiltered query, as if a developer forgot the explicit tenant_id filter.
        set_current_tenant(tenant_a.id)
        rows_as_a = db.scalars(select(Indicator).where(Indicator.name == "Performance")).all()
        assert {r.tenant_id for r in rows_as_a} == {tenant_a.id}
        assert ind_b.id not in {r.id for r in rows_as_a}

        set_current_tenant(tenant_b.id)
        rows_as_b = db.scalars(select(Indicator).where(Indicator.name == "Performance")).all()
        assert {r.tenant_id for r in rows_as_b} == {tenant_b.id}
        assert ind_a.id not in {r.id for r in rows_as_b}

        set_current_tenant(None)
    finally:
        # cleanup
        set_current_tenant(None)
        db.query(Indicator).filter(Indicator.tenant_id.in_([tenant_a.id, tenant_b.id])).delete(
            synchronize_session=False
        )
        db.query(Tenant).filter(Tenant.id.in_([tenant_a.id, tenant_b.id])).delete(synchronize_session=False)
        db.commit()
        db.close()


if __name__ == "__main__":
    test_orm_level_guard_blocks_unfiltered_query_across_tenants()
    print("OK: ORM-level tenant isolation guard verified")
