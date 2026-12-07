"""Tests for the "Minha Equipe" (supervisor/team) feature: recursive hierarchy resolution,
cross-manager isolation, and the 3 management actions (reassign manager, correct a daily result,
feedback notes). Same style as the rest of this project's tests (direct function calls with real
SQLAlchemy objects, no TestClient/HTTP -- see test_assistant_features.py)."""

import sys
import uuid
from datetime import date, timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import pytest
from fastapi import HTTPException

from core.database import Base, SessionLocal, engine
from core.deps import require_manager_or_admin
from models.audit import AuditLog
from models.cycle import CycleSnapshot
from models.indicator import Indicator, IndicatorTier
from models.result import DailyResult
from models.team_note import TeamNote
from models.tenant import Tenant
from models.user import User
from routers.team import (
    CorrectResultIn,
    ReassignManagerIn,
    TeamNoteIn,
    add_team_note,
    correct_result,
    get_team_member,
    get_team_results,
    get_team_tree,
    list_team_notes,
    reassign_manager,
)
from services.calculation import compute_monthly_result
from services.team import compute_team_results, descendant_user_ids


@pytest.fixture
def db():
    Base.metadata.create_all(bind=engine)
    session = SessionLocal()
    yield session
    session.close()


def _make_tenant(db, slug: str) -> Tenant:
    tenant = Tenant(slug=slug, name=slug, closing_day=25)
    db.add(tenant)
    db.flush()
    return tenant


def _make_user(db, tenant: Tenant, email: str, role: str = "employee", parent=None) -> User:
    user = User(
        tenant_id=tenant.id,
        email=email,
        password_hash="x",
        name=email.split("@")[0],
        role=role,
        parent_immediate_user_id=parent.id if parent else None,
    )
    db.add(user)
    db.flush()
    return user


def _make_indicator(db, tenant: Tenant, name: str = "Performance") -> Indicator:
    indicator = Indicator(tenant_id=tenant.id, name=name, format=3, normalization_strategy="simple_ratio", max_coins=60)
    db.add(indicator)
    db.flush()
    for band in (
        dict(tier_index=0, label="Diamante", color_hex="#22D3EE", hit_min=150, hit_max=99999, earn_rate=0.8),
        dict(tier_index=1, label="Ouro", color_hex="#FFC933", hit_min=100, hit_max=149.99, earn_rate=0.68),
        dict(tier_index=2, label="Prata", color_hex="#5AC8FA", hit_min=50, hit_max=99.99, earn_rate=0.33),
        dict(tier_index=3, label="Bronze", color_hex="#FF5252", hit_min=0, hit_max=49.99, earn_rate=0.0),
    ):
        db.add(IndicatorTier(tenant_id=tenant.id, indicator_id=indicator.id, **band))
    db.flush()
    return indicator


def _seed_daily_results(db, tenant, user, indicator, start, end, original_result, original_goal):
    current = start
    while current <= end:
        db.add(
            DailyResult(
                tenant_id=tenant.id,
                user_id=user.id,
                indicator_id=indicator.id,
                date=current,
                original_result=original_result,
                original_goal=original_goal,
                source="manual",
            )
        )
        current += timedelta(days=1)


def _cleanup(db, tenant_ids):
    db.query(TeamNote).filter(TeamNote.tenant_id.in_(tenant_ids)).delete(synchronize_session=False)
    db.query(AuditLog).filter(AuditLog.tenant_id.in_(tenant_ids)).delete(synchronize_session=False)
    db.query(CycleSnapshot).filter(CycleSnapshot.tenant_id.in_(tenant_ids)).delete(synchronize_session=False)
    db.query(DailyResult).filter(DailyResult.tenant_id.in_(tenant_ids)).delete(synchronize_session=False)
    db.query(IndicatorTier).filter(IndicatorTier.tenant_id.in_(tenant_ids)).delete(synchronize_session=False)
    db.query(Indicator).filter(Indicator.tenant_id.in_(tenant_ids)).delete(synchronize_session=False)
    db.query(User).filter(User.tenant_id.in_(tenant_ids)).delete(synchronize_session=False)
    db.query(Tenant).filter(Tenant.id.in_(tenant_ids)).delete(synchronize_session=False)
    db.commit()


def test_recursive_descendant_query_includes_indirect_reports(db):
    tenant = _make_tenant(db, f"t-tree-{uuid.uuid4().hex[:8]}")
    manager = _make_user(db, tenant, "mgr@teste.dev", role="manager")
    sub_lead = _make_user(db, tenant, "sub@teste.dev", role="manager", parent=manager)
    employee = _make_user(db, tenant, "emp@teste.dev", role="employee", parent=sub_lead)
    db.commit()
    try:
        ids = descendant_user_ids(db, tenant.id, manager.id)
        assert sub_lead.id in ids
        assert employee.id in ids
    finally:
        _cleanup(db, [tenant.id])


def test_manager_a_cannot_see_manager_bs_reports(db):
    tenant = _make_tenant(db, f"t-cross-{uuid.uuid4().hex[:8]}")
    manager_a = _make_user(db, tenant, "a@teste.dev", role="manager")
    manager_b = _make_user(db, tenant, "b@teste.dev", role="manager")
    report_a = _make_user(db, tenant, "repa@teste.dev", role="employee", parent=manager_a)
    report_b = _make_user(db, tenant, "repb@teste.dev", role="employee", parent=manager_b)
    db.commit()

    try:
        tree_a = get_team_tree(year=2026, month=7, indicator_id=None, attribute_id=None, current=manager_a, db=db)
        ids_in_tree_a = _flatten_ids(tree_a["root"])
        assert str(report_a.id) in ids_in_tree_a
        assert str(report_b.id) not in ids_in_tree_a

        results_a = get_team_results(year=2026, month=7, attribute_id=None, current=manager_a, db=db)
        member_ids_a = {m["user_id"] for m in results_a["members"]}
        assert str(report_a.id) in member_ids_a
        assert str(report_b.id) not in member_ids_a

        with pytest.raises(HTTPException) as exc:
            get_team_member(str(report_b.id), year=2026, month=7, attribute_id=None, current=manager_a, db=db)
        assert exc.value.status_code == 404

        with pytest.raises(HTTPException) as exc:
            correct_result(
                str(report_b.id), 1, date(2026, 7, 1),
                CorrectResultIn(original_result=1, original_goal=1),
                current=manager_a, db=db,
            )
        assert exc.value.status_code == 404
    finally:
        _cleanup(db, [tenant.id])


def _flatten_ids(node) -> set[str]:
    if node is None:
        return set()
    ids = {node["id"]}
    for child in node["children"]:
        ids |= _flatten_ids(child)
    return ids


def test_employee_role_forbidden_from_team_endpoints(db):
    tenant = _make_tenant(db, f"t-403-{uuid.uuid4().hex[:8]}")
    employee = _make_user(db, tenant, "func@teste.dev", role="employee")
    db.commit()
    try:
        with pytest.raises(HTTPException) as exc:
            require_manager_or_admin(user=employee)
        assert exc.value.status_code == 403
    finally:
        _cleanup(db, [tenant.id])


def test_team_member_endpoint_404s_for_non_descendant(db):
    tenant = _make_tenant(db, f"t-404-{uuid.uuid4().hex[:8]}")
    manager = _make_user(db, tenant, "mgr2@teste.dev", role="manager")
    unrelated = _make_user(db, tenant, "unrelated@teste.dev", role="employee")
    db.commit()
    try:
        with pytest.raises(HTTPException) as exc:
            get_team_member(str(unrelated.id), year=2026, month=7, attribute_id=None, current=manager, db=db)
        assert exc.value.status_code == 404
    finally:
        _cleanup(db, [tenant.id])


def test_compute_team_results_matches_per_user_calculation(db):
    tenant = _make_tenant(db, f"t-bulk-{uuid.uuid4().hex[:8]}")
    manager = _make_user(db, tenant, "mgr3@teste.dev", role="manager")
    report = _make_user(db, tenant, "rep3@teste.dev", role="employee", parent=manager)
    indicator = _make_indicator(db, tenant)
    start, end = date(2026, 6, 26), date(2026, 7, 25)
    _seed_daily_results(db, tenant, report, indicator, start, end, original_result=75, original_goal=100)
    db.commit()

    try:
        bulk = compute_team_results(db, tenant, [report.id], 2026, 7)
        bulk_entry = next(e for e in bulk[report.id] if e["indicator"]["_id"] == indicator.id)

        single = compute_monthly_result(db, tenant.id, tenant.closing_day, report.id, 2026, 7)
        single_entry = next(r for r in single["data"]["results"] if r["indicator"]["_id"] == indicator.id)

        assert round(bulk_entry["result"]["hit"], 6) == round(single_entry["result"]["hit"], 6)
        assert bulk_entry["groupIndex"] == single_entry["groupIndex"]
        assert round(bulk_entry["earned"], 2) == round(single_entry["earned"], 2)
        assert round(bulk_entry["maxToEarn"], 2) == round(single_entry["maxToEarn"], 2)
    finally:
        _cleanup(db, [tenant.id])


def test_reassign_manager_rejects_cycle_and_cross_tenant(db):
    tenant = _make_tenant(db, f"t-reassign-{uuid.uuid4().hex[:8]}")
    other_tenant = _make_tenant(db, f"t-other-{uuid.uuid4().hex[:8]}")
    manager = _make_user(db, tenant, "mgr4@teste.dev", role="manager")
    sub_lead = _make_user(db, tenant, "sub4@teste.dev", role="manager", parent=manager)
    other_tenant_manager = _make_user(db, other_tenant, "othertenant@teste.dev", role="manager")
    db.commit()

    try:
        # Ciclo: mover `manager` para ser gerido por `sub_lead`, que já é descendente de `manager`.
        with pytest.raises(HTTPException) as exc:
            reassign_manager(
                str(manager.id), ReassignManagerIn(new_manager_id=str(sub_lead.id)), current=manager, db=db
            )
        assert exc.value.status_code == 400

        # Gestor de outro tenant não é um alvo válido.
        with pytest.raises(HTTPException) as exc:
            reassign_manager(
                str(sub_lead.id), ReassignManagerIn(new_manager_id=str(other_tenant_manager.id)),
                current=manager, db=db,
            )
        assert exc.value.status_code == 422
    finally:
        _cleanup(db, [tenant.id, other_tenant.id])


def test_correct_result_persists_source_audits_and_invalidates_snapshot(db):
    tenant = _make_tenant(db, f"t-correct-{uuid.uuid4().hex[:8]}")
    manager = _make_user(db, tenant, "mgr5@teste.dev", role="manager")
    report = _make_user(db, tenant, "rep5@teste.dev", role="employee", parent=manager)
    indicator = _make_indicator(db, tenant)

    correction_date = date(2026, 6, 30)
    db.add(
        CycleSnapshot(
            tenant_id=tenant.id, user_id=report.id, attribute_value_id="all",
            cycle_year=2026, cycle_month=7,
            start_date=date(2026, 6, 26), end_date=date(2026, 7, 25),
            payload_json={"data": {"results": []}},
        )
    )
    db.commit()

    try:
        result = correct_result(
            str(report.id), indicator.id, correction_date,
            CorrectResultIn(original_result=42, original_goal=100),
            current=manager, db=db,
        )
        assert result["source"] == "manual_correction"

        row = db.query(DailyResult).filter(
            DailyResult.tenant_id == tenant.id, DailyResult.user_id == report.id,
            DailyResult.indicator_id == indicator.id, DailyResult.date == correction_date,
        ).one()
        assert row.original_result == 42
        assert row.source == "manual_correction"

        remaining_snapshot = db.query(CycleSnapshot).filter(
            CycleSnapshot.tenant_id == tenant.id, CycleSnapshot.user_id == report.id,
            CycleSnapshot.cycle_year == 2026, CycleSnapshot.cycle_month == 7,
        ).first()
        assert remaining_snapshot is None

        audit_row = db.query(AuditLog).filter(
            AuditLog.tenant_id == tenant.id, AuditLog.action == "team.correct_result"
        ).one()
        assert audit_row.log_metadata["new_original_result"] == 42
    finally:
        _cleanup(db, [tenant.id])


def test_team_notes_add_and_list(db):
    tenant = _make_tenant(db, f"t-notes-{uuid.uuid4().hex[:8]}")
    manager = _make_user(db, tenant, "mgr6@teste.dev", role="manager")
    report = _make_user(db, tenant, "rep6@teste.dev", role="employee", parent=manager)
    db.commit()

    try:
        created = add_team_note(
            str(report.id), TeamNoteIn(reference_year=2026, reference_month=7, body="Bom trabalho neste ciclo"),
            current=manager, db=db,
        )
        assert created.body == "Bom trabalho neste ciclo"
        assert created.author_name == manager.name

        notes = list_team_notes(str(report.id), current=manager, db=db)
        assert len(notes) == 1
        assert notes[0].id == created.id
    finally:
        _cleanup(db, [tenant.id])


if __name__ == "__main__":
    raise SystemExit(pytest.main([__file__, "-v"]))
