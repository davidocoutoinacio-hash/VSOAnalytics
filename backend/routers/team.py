import uuid
from datetime import date, datetime

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from core.database import get_db
from core.deps import require_manager_or_admin
from models.indicator import Indicator
from models.result import DailyResult
from models.team_note import TeamNote
from models.tenant import Tenant
from models.user import User
from services import audit
from services.calculation import cycle_for_date, cycle_range
from services.cycle_cache import get_monthly_result, invalidate_if_closed
from services.team import (
    build_tree_node,
    compute_team_results,
    descendant_user_ids,
    load_children_map,
    load_hierarchy_level_names,
)

router = APIRouter(prefix="/team", tags=["team"])


def _default_cycle(tenant: Tenant) -> tuple[int, int]:
    return cycle_for_date(tenant.closing_day, date.today())


def _require_team_member(db: Session, current: User, user_id: str) -> User:
    """Resolves `user_id` to a same-tenant User AND proves it's under `current`'s org (unless
    `current` is tenant_admin). Always 404s (never 403) on a non-descendant, to avoid confirming
    that a user id exists in another manager's branch."""
    try:
        target_id = uuid.UUID(user_id)
    except ValueError:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Funcionário não encontrado")

    target = db.scalar(select(User).where(User.id == target_id, User.tenant_id == current.tenant_id))
    if target is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Funcionário não encontrado")

    if current.role != "tenant_admin" and target.id != current.id:
        if target.id not in descendant_user_ids(db, current.tenant_id, current.id):
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Funcionário não encontrado")

    return target


def _attr_filter(attribute_id: str | None) -> str | None:
    return attribute_id if (attribute_id and attribute_id != "-1") else None


class ManagerOption(BaseModel):
    id: str
    name: str


@router.get("/managers", response_model=list[ManagerOption])
def list_managers(
    current: User = Depends(require_manager_or_admin), db: Session = Depends(get_db)
) -> list[ManagerOption]:
    """Lightweight roster of managers/tenant_admins in the tenant, for the "reatribuir gestor"
    selector -- `/employees` can't be reused here since it's tenant_admin-only and a plain manager
    must be able to reassign their own reports."""
    rows = db.scalars(
        select(User)
        .where(User.tenant_id == current.tenant_id, User.role.in_(("manager", "tenant_admin")), User.active.is_(True))
        .order_by(User.name)
    ).all()
    return [ManagerOption(id=str(r.id), name=r.name) for r in rows]


@router.get("/tree")
def get_team_tree(
    year: int | None = Query(default=None),
    month: int | None = Query(default=None),
    indicator_id: int | None = Query(default=None),
    attribute_id: str | None = Query(default=None),
    current: User = Depends(require_manager_or_admin),
    db: Session = Depends(get_db),
) -> dict:
    tenant = db.get(Tenant, current.tenant_id)
    if year is None or month is None:
        year, month = _default_cycle(tenant)

    if indicator_id is None:
        indicator_id = tenant.coins_indicator_id
    if indicator_id is None:
        first = db.scalar(
            select(Indicator)
            .where(Indicator.tenant_id == current.tenant_id, Indicator.active.is_(True))
            .order_by(Indicator.sort_order)
        )
        indicator_id = first.id if first else None

    descendant_ids = descendant_user_ids(db, current.tenant_id, current.id)
    all_ids = [current.id, *descendant_ids]
    users, children_map = load_children_map(db, current.tenant_id, all_ids)
    level_names = load_hierarchy_level_names(db, current.tenant_id)

    results_by_user = (
        compute_team_results(db, tenant, all_ids, year, month, attribute_value_id=_attr_filter(attribute_id))
        if indicator_id is not None
        else {}
    )

    root_user = users.get(current.id, current)
    tree = build_tree_node(root_user, children_map, results_by_user, indicator_id, level_names)

    start_date, end_date = cycle_range(tenant.closing_day, year, month)
    return {
        "indicator_id": indicator_id,
        "year": year,
        "month": month,
        "cycle_start": start_date.isoformat(),
        "cycle_end": end_date.isoformat(),
        "root": tree,
    }


@router.get("/member/{user_id}")
def get_team_member(
    user_id: str,
    year: int = Query(...),
    month: int = Query(...),
    attribute_id: str | None = Query(default=None),
    current: User = Depends(require_manager_or_admin),
    db: Session = Depends(get_db),
) -> dict:
    target = _require_team_member(db, current, user_id)
    tenant = db.get(Tenant, current.tenant_id)
    payload, was_cached = get_monthly_result(
        db, tenant, target.id, year, month, attribute_value_id=_attr_filter(attribute_id), show_days=True
    )
    payload["_cached"] = was_cached
    payload["member"] = {"id": str(target.id), "name": target.name, "avatar_url": target.avatar_url}
    return payload


@router.get("/results")
def get_team_results(
    year: int | None = Query(default=None),
    month: int | None = Query(default=None),
    attribute_id: str | None = Query(default=None),
    current: User = Depends(require_manager_or_admin),
    db: Session = Depends(get_db),
) -> dict:
    tenant = db.get(Tenant, current.tenant_id)
    if year is None or month is None:
        year, month = _default_cycle(tenant)

    descendant_ids = descendant_user_ids(db, current.tenant_id, current.id)
    users, _ = load_children_map(db, current.tenant_id, descendant_ids)
    results_by_user = compute_team_results(
        db, tenant, descendant_ids, year, month, attribute_value_id=_attr_filter(attribute_id)
    )

    indicators = db.scalars(
        select(Indicator)
        .where(Indicator.tenant_id == current.tenant_id, Indicator.active.is_(True))
        .order_by(Indicator.sort_order)
    ).all()

    members = [
        {
            "user_id": str(u.id),
            "name": u.name,
            "avatar_url": u.avatar_url,
            "indicators": results_by_user.get(u.id, []),
        }
        for u in sorted(users.values(), key=lambda u: u.name)
    ]

    start_date, end_date = cycle_range(tenant.closing_day, year, month)
    return {
        "year": year,
        "month": month,
        "cycle_start": start_date.isoformat(),
        "cycle_end": end_date.isoformat(),
        "indicators": [{"id": ind.id, "name": ind.name} for ind in indicators],
        "members": members,
    }


# ---------------------------------------------------------------------------
# Ações de gestão: reatribuir gestor, corrigir resultado, notas de feedback.
# ---------------------------------------------------------------------------


class ReassignManagerIn(BaseModel):
    new_manager_id: str


@router.patch("/member/{user_id}/manager")
def reassign_manager(
    user_id: str,
    body: ReassignManagerIn,
    current: User = Depends(require_manager_or_admin),
    db: Session = Depends(get_db),
) -> dict:
    target = _require_team_member(db, current, user_id)

    try:
        new_manager_id = uuid.UUID(body.new_manager_id)
    except ValueError:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "new_manager_id inválido")

    if new_manager_id == target.id:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Um funcionário não pode ser seu próprio gestor")

    new_manager = db.scalar(
        select(User).where(
            User.id == new_manager_id, User.tenant_id == current.tenant_id, User.active.is_(True)
        )
    )
    if new_manager is None or new_manager.role not in ("manager", "tenant_admin"):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Novo gestor inválido")

    # Evita ciclo: o novo gestor não pode ser um descendente do próprio funcionário sendo movido.
    if new_manager_id in descendant_user_ids(db, current.tenant_id, target.id):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Isso criaria um ciclo na hierarquia")

    old_manager_id = target.parent_immediate_user_id
    target.parent_immediate_user_id = new_manager_id
    db.commit()

    audit.log(
        db,
        current.tenant_id,
        current.id,
        "team.reassign_manager",
        {
            "employee_id": str(target.id),
            "old_manager_id": str(old_manager_id) if old_manager_id else None,
            "new_manager_id": str(new_manager_id),
        },
    )
    return {"id": str(target.id), "parent_immediate_user_id": str(new_manager_id)}


class CorrectResultIn(BaseModel):
    original_result: float
    original_goal: float
    attribute_value_id: str | None = None


@router.patch("/member/{user_id}/results/{indicator_id}/{result_date}")
def correct_result(
    user_id: str,
    indicator_id: int,
    result_date: date,
    body: CorrectResultIn,
    current: User = Depends(require_manager_or_admin),
    db: Session = Depends(get_db),
) -> dict:
    target = _require_team_member(db, current, user_id)

    indicator = db.scalar(
        select(Indicator).where(Indicator.id == indicator_id, Indicator.tenant_id == current.tenant_id)
    )
    if indicator is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Indicador não encontrado")

    attribute_value_id = uuid.UUID(body.attribute_value_id) if body.attribute_value_id else None

    existing = db.scalar(
        select(DailyResult).where(
            DailyResult.tenant_id == current.tenant_id,
            DailyResult.user_id == target.id,
            DailyResult.indicator_id == indicator_id,
            DailyResult.attribute_value_id == attribute_value_id,
            DailyResult.date == result_date,
        )
    )
    old_original_result = existing.original_result if existing else None
    old_original_goal = existing.original_goal if existing else None

    if existing is not None:
        existing.original_result = body.original_result
        existing.original_goal = body.original_goal
        existing.source = "manual_correction"
        row = existing
    else:
        row = DailyResult(
            tenant_id=current.tenant_id,
            user_id=target.id,
            indicator_id=indicator_id,
            attribute_value_id=attribute_value_id,
            date=result_date,
            original_result=body.original_result,
            original_goal=body.original_goal,
            source="manual_correction",
        )
        db.add(row)
    db.commit()
    db.refresh(row)

    tenant = db.get(Tenant, current.tenant_id)
    invalidate_if_closed(db, tenant, target.id, result_date)

    audit.log(
        db,
        current.tenant_id,
        current.id,
        "team.correct_result",
        {
            "employee_id": str(target.id),
            "indicator_id": indicator_id,
            "date": result_date.isoformat(),
            "old_original_result": old_original_result,
            "old_original_goal": old_original_goal,
            "new_original_result": body.original_result,
            "new_original_goal": body.original_goal,
        },
    )
    return {
        "id": row.id,
        "user_id": str(row.user_id),
        "indicator_id": row.indicator_id,
        "date": row.date,
        "original_result": row.original_result,
        "original_goal": row.original_goal,
        "source": row.source,
    }


class TeamNoteIn(BaseModel):
    reference_year: int
    reference_month: int
    body: str = Field(min_length=1)


class TeamNoteOut(BaseModel):
    id: str
    employee_id: str
    author_id: str
    author_name: str
    reference_year: int
    reference_month: int
    body: str
    created_at: datetime


@router.get("/member/{user_id}/notes", response_model=list[TeamNoteOut])
def list_team_notes(
    user_id: str,
    current: User = Depends(require_manager_or_admin),
    db: Session = Depends(get_db),
) -> list[TeamNoteOut]:
    target = _require_team_member(db, current, user_id)
    rows = db.scalars(
        select(TeamNote)
        .where(TeamNote.tenant_id == current.tenant_id, TeamNote.employee_id == target.id)
        .order_by(TeamNote.created_at.desc())
    ).all()
    author_ids = {r.author_id for r in rows}
    authors = {
        u.id: u.name
        for u in db.scalars(
            select(User).where(User.tenant_id == current.tenant_id, User.id.in_(author_ids))
        ).all()
    }
    return [
        TeamNoteOut(
            id=str(r.id),
            employee_id=str(r.employee_id),
            author_id=str(r.author_id),
            author_name=authors.get(r.author_id, ""),
            reference_year=r.reference_year,
            reference_month=r.reference_month,
            body=r.body,
            created_at=r.created_at,
        )
        for r in rows
    ]


@router.post("/member/{user_id}/notes", response_model=TeamNoteOut, status_code=status.HTTP_201_CREATED)
def add_team_note(
    user_id: str,
    body: TeamNoteIn,
    current: User = Depends(require_manager_or_admin),
    db: Session = Depends(get_db),
) -> TeamNoteOut:
    target = _require_team_member(db, current, user_id)
    note = TeamNote(
        tenant_id=current.tenant_id,
        employee_id=target.id,
        author_id=current.id,
        reference_year=body.reference_year,
        reference_month=body.reference_month,
        body=body.body,
    )
    db.add(note)
    db.commit()
    db.refresh(note)
    audit.log(
        db, current.tenant_id, current.id, "team.add_note", {"employee_id": str(target.id), "note_id": str(note.id)}
    )
    return TeamNoteOut(
        id=str(note.id),
        employee_id=str(note.employee_id),
        author_id=str(note.author_id),
        author_name=current.name,
        reference_year=note.reference_year,
        reference_month=note.reference_month,
        body=note.body,
        created_at=note.created_at,
    )
