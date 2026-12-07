"""Manager/report hierarchy + team-scoped KPI aggregation.

Builds "everyone under me" from `User.parent_immediate_user_id` via a recursive CTE -- NOT from
`UserParent` (that table has no write path anywhere in this codebase yet, so it's always empty;
see PLAN.md / docs for the "Telas de Supervisor" feature). The recursive CTE is correct by
construction and needs no backfill.
"""

from typing import Iterable
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from models.indicator import Indicator
from models.result import DailyResult
from models.tenant import Tenant
from models.user import HierarchyLevel, User
from services.calculation import compute_earned, cycle_range, determine_tier, format_value, get_active_tiers, normalize


def descendant_user_ids(db: Session, tenant_id, manager_id) -> list[UUID]:
    """All direct + indirect reports of `manager_id`, arbitrary depth."""
    base = (
        select(User.id)
        .where(User.tenant_id == tenant_id, User.parent_immediate_user_id == manager_id)
        .cte(name="team_descendants", recursive=True)
    )
    recursive = select(User.id).join(base, User.parent_immediate_user_id == base.c.id).where(
        User.tenant_id == tenant_id
    )
    tree = base.union_all(recursive)
    return list(db.scalars(select(tree.c.id)).all())


def compute_team_results(
    db: Session,
    tenant: Tenant,
    member_ids: Iterable[UUID],
    year: int,
    month: int,
    attribute_value_id: str | None = None,
) -> dict[UUID, list[dict]]:
    """One batched query across all `member_ids`, mirroring `calculation.compute_monthly_result`'s
    exact per-day normalize/tier/earn math (same functions, not reimplemented) but WITHOUT
    persisting back onto `DailyResult` rows -- this is a read-only aggregate for many users at
    once, so mutating every row here would be a much larger, riskier write than the per-user path
    `services/cycle_cache.get_monthly_result` already owns.
    """
    member_ids = list(member_ids)
    result: dict[UUID, list[dict]] = {uid: [] for uid in member_ids}
    if not member_ids:
        return result

    start_date, end_date = cycle_range(tenant.closing_day, year, month)
    cycle_days = (end_date - start_date).days + 1

    query = select(DailyResult).where(
        DailyResult.tenant_id == tenant.id,
        DailyResult.user_id.in_(member_ids),
        DailyResult.date >= start_date,
        DailyResult.date <= end_date,
    )
    if attribute_value_id:
        query = query.where(DailyResult.attribute_value_id == attribute_value_id)
    rows = list(db.scalars(query).all())
    if not rows:
        return result

    by_user_indicator: dict[tuple[UUID, int], list[DailyResult]] = {}
    indicator_ids: set[int] = set()
    for row in rows:
        by_user_indicator.setdefault((row.user_id, row.indicator_id), []).append(row)
        indicator_ids.add(row.indicator_id)

    indicators = {
        ind.id: ind
        for ind in db.scalars(
            select(Indicator).where(Indicator.tenant_id == tenant.id, Indicator.id.in_(indicator_ids))
        ).all()
    }
    tiers_by_indicator = {ind_id: get_active_tiers(db, tenant.id, ind_id) for ind_id in indicator_ids}

    for (user_id, indicator_id), day_rows in by_user_indicator.items():
        indicator = indicators.get(indicator_id)
        if indicator is None or not indicator.active:
            continue
        tiers = tiers_by_indicator[indicator_id]
        per_day_max = (indicator.max_coins / cycle_days) if cycle_days else 0.0

        total_earned = 0.0
        total_max = 0.0
        total_original_result = 0.0
        total_original_goal = 0.0
        for row in day_rows:
            norm = normalize(indicator, row.original_result, row.original_goal)
            tier = determine_tier(tiers, norm.hit)
            total_earned += compute_earned(per_day_max, tier)
            total_max += per_day_max
            total_original_result += row.original_result
            total_original_goal += row.original_goal

        agg_norm = normalize(indicator, total_original_result, total_original_goal)
        agg_tier = determine_tier(tiers, agg_norm.hit)

        result[user_id].append(
            {
                "indicator": {"_id": indicator.id, "name": indicator.name},
                "result": {
                    "resultFormated": format_value(agg_norm.result, indicator.format, indicator.decimal_places),
                    "goalFormated": format_value(agg_norm.goal, indicator.format, indicator.decimal_places),
                    "hit": agg_norm.hit,
                    "result": agg_norm.result,
                    "goal": agg_norm.goal,
                },
                "earned": total_earned,
                "maxToEarn": total_max,
                "groupIndex": agg_tier.tier_index if agg_tier else None,
                "tier_label": agg_tier.label if agg_tier else None,
                "tier_color_hex": agg_tier.color_hex if agg_tier else None,
            }
        )

    return result


def build_tree_node(
    user: User,
    children_map: dict[UUID, list[User]],
    results_by_user: dict[UUID, list[dict]],
    indicator_id: int,
    level_names: dict[int, str],
) -> dict:
    entries = results_by_user.get(user.id, [])
    entry = next((e for e in entries if e["indicator"]["_id"] == indicator_id), None)
    return {
        "id": str(user.id),
        "name": user.name,
        "avatar_url": user.avatar_url,
        "hierarchy_level_name": level_names.get(user.hierarchy_level_id) if user.hierarchy_level_id else None,
        "tier": (
            {"tier_index": entry["groupIndex"], "label": entry["tier_label"], "color_hex": entry["tier_color_hex"]}
            if entry
            else None
        ),
        "result_formated": entry["result"]["resultFormated"] if entry else None,
        "goal_formated": entry["result"]["goalFormated"] if entry else None,
        "children": [
            build_tree_node(child, children_map, results_by_user, indicator_id, level_names)
            for child in children_map.get(user.id, [])
        ],
    }


def load_hierarchy_level_names(db: Session, tenant_id) -> dict[int, str]:
    return {lvl.id: lvl.name for lvl in db.scalars(select(HierarchyLevel).where(HierarchyLevel.tenant_id == tenant_id)).all()}


def load_children_map(db: Session, tenant_id, user_ids: Iterable[UUID]) -> tuple[dict[UUID, User], dict[UUID, list[User]]]:
    """Loads the given users, keyed by id, plus a parent_id -> [User] map among them."""
    users = {
        u.id: u
        for u in db.scalars(select(User).where(User.tenant_id == tenant_id, User.id.in_(list(user_ids)))).all()
    }
    children_map: dict[UUID, list[User]] = {}
    for u in users.values():
        if u.parent_immediate_user_id is not None:
            children_map.setdefault(u.parent_immediate_user_id, []).append(u)
    for bucket in children_map.values():
        bucket.sort(key=lambda u: u.name)
    return users, children_map
