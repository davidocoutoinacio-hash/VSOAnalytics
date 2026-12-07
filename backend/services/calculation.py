"""Cycle math + result-normalization pipeline.

Generalizes a common monthly-aggregation pseudocode (the design notes) to
read tenant/indicator configuration instead of one hardcoded company's constants.

Two things are VSO Analytics-original design decisions, not external requirements -- called out here
because the design notes describes the source system pulling pre-aggregated monthly data from an
upstream system, whereas VSO Analytics ingests raw DAILY data and must derive both a monthly aggregate
figure and a day-by-day breakdown from it:

1. Per-day `max_to_earn` = indicator.max_coins / cycle_length_days (an even split across the
   cycle), so days[] entries sum exactly to the indicator's configured monthly max. The original
   platform's actual per-day distribution was never confirmed (the design notes notes most days
   showing 0/0, which is inconclusive).
2. The indicator-level `earned`/`maxToEarn` shown in the monthly payload is the SUM of the daily
   entries (not an independent recomputation from the monthly-aggregate hit). This keeps the
   "Nível Geral" gauge (sum of earned/maxToEarn across indicators) internally consistent with the
   day view. The monthly-aggregate `hit`/`groupIndex` shown for the indicator's own badge is
   computed separately, from the summed originalResult/originalGoal -- so it CAN legitimately
   diverge from what earned/maxToEarn implies. This mirrors a duality already confirmed in the
   original design itself (see the design notes for the two-unrelated-tier-mechanisms finding).
"""

from dataclasses import dataclass
from datetime import date, timedelta
from typing import Callable

from sqlalchemy import select
from sqlalchemy.orm import Session

from models.indicator import FORMAT_HOUR, FORMAT_INTEGER, FORMAT_PERCENTAGE, Indicator, IndicatorTier
from models.result import DailyResult


def cycle_range(closing_day: int, year: int, month: int) -> tuple[date, date]:
    """Cycle of month M runs from (closing_day + 1) of month M-1 through closing_day of month M."""
    end_date = date(year, month, closing_day)
    if month == 1:
        start_year, start_month = year - 1, 12
    else:
        start_year, start_month = year, month - 1
    start_date = date(start_year, start_month, closing_day) + timedelta(days=1)
    return start_date, end_date


def cycle_for_date(closing_day: int, ref_date: date) -> tuple[int, int]:
    """Which (year, month) cycle a given date falls into."""
    if ref_date.day > closing_day:
        if ref_date.month == 12:
            return ref_date.year + 1, 1
        return ref_date.year, ref_date.month + 1
    return ref_date.year, ref_date.month


@dataclass
class Normalized:
    result: float
    goal: float
    hit: float


def normalize_simple_ratio(indicator: Indicator, original_result: float, original_goal: float) -> Normalized:
    result, goal = original_result, original_goal
    hit = result / goal if goal else 0.0
    return Normalized(result=result, goal=goal, hit=hit)


def normalize_legacy_factor(indicator: Indicator, original_result: float, original_goal: float) -> Normalized:
    """EXPERIMENTAL / unconfirmed. Reproduces the per-format formulas documented in
    the design notes, validated against percentage-format samples (Csat, RPC) exactly.
    Integer-format samples in that doc were inconsistent between indicators (Performance's goal
    matches `f0/f1`; Moedas's goal matches `originalGoal/f1`) -- since a common
    own doc admits this is inferred, we fall back to `originalGoal/f1` whenever `factor_f0` isn't
    configured, and use `f0/f1` when it is. Hour format has no confirmed numeric example at all.
    """
    f0 = indicator.factor_f0 if indicator.factor_f0 is not None else 1.0
    f1 = indicator.factor_f1 if indicator.factor_f1 is not None else 1.0
    f2 = indicator.factor_f2 if indicator.factor_f2 is not None else 1.0

    if indicator.format == FORMAT_PERCENTAGE:
        result = original_result / f0 if f0 else 0.0
        goal = original_goal / f1 if f1 else 0.0
    elif indicator.format == FORMAT_HOUR:
        result = original_result / f1 / f2 if f1 and f2 else 0.0
        goal = original_goal / f1 / f2 if f1 and f2 else 0.0
    else:  # FORMAT_INTEGER
        result = original_result / f1 if f1 else 0.0
        if indicator.factor_f0 is not None and f1:
            goal = f0 / f1
        else:
            goal = original_goal / f1 if f1 else 0.0

    hit = result / goal if goal else 0.0
    return Normalized(result=result, goal=goal, hit=hit)


NORMALIZERS: dict[str, Callable[[Indicator, float, float], Normalized]] = {
    "simple_ratio": normalize_simple_ratio,
    "legacy_factor": normalize_legacy_factor,
}


def normalize(indicator: Indicator, original_result: float, original_goal: float) -> Normalized:
    fn = NORMALIZERS.get(indicator.normalization_strategy, normalize_simple_ratio)
    return fn(indicator, original_result, original_goal)


def seconds_to_hms(total_seconds: float) -> str:
    total_seconds = max(0, round(total_seconds))
    hours, remainder = divmod(total_seconds, 3600)
    minutes, seconds = divmod(remainder, 60)
    return f"{hours:02d}:{minutes:02d}:{seconds:02d}"


def format_value(value: float, format_id: int, decimal_places: int) -> str:
    if format_id == FORMAT_PERCENTAGE:
        return f"{value * 100:.{decimal_places}f}%"
    if format_id == FORMAT_HOUR:
        return seconds_to_hms(value)
    return str(round(value))


def determine_tier(tiers: list[IndicatorTier], hit: float) -> IndicatorTier | None:
    """`tiers` should be the ACTIVE tiers for one indicator. `hit_min`/`hit_max` on IndicatorTier
    are stored as percentage points (0-100+), so we scale the ratio `hit` accordingly."""
    hit_pct = hit * 100
    for tier in tiers:
        if tier.hit_min <= hit_pct <= tier.hit_max:
            return tier
    return None


def compute_earned(max_to_earn: float, tier: IndicatorTier | None) -> float:
    if tier is None:
        return 0.0
    return max_to_earn * tier.earn_rate


def get_active_tiers(db: Session, tenant_id, indicator_id: int) -> list[IndicatorTier]:
    return list(
        db.scalars(
            select(IndicatorTier)
            .where(
                IndicatorTier.tenant_id == tenant_id,
                IndicatorTier.indicator_id == indicator_id,
                IndicatorTier.active.is_(True),
            )
            .order_by(IndicatorTier.tier_index)
        ).all()
    )


def compute_monthly_result(
    db: Session,
    tenant_id,
    closing_day: int,
    user_id,
    year: int,
    month: int,
    attribute_value_id: str | None = None,
) -> dict:
    """Returns the IndicadorFull[]-shaped contract (the design notes), generalized to read
    tenant/indicator config. Always computes and includes `days[]` internally (cheap once the
    daily rows are loaded); routers/results.py strips it out when show_days=False was requested.
    Also persists the recomputed per-day cache fields (result/goal/hit/tier_index/earned/
    max_to_earn) back onto each DailyResult row for reuse/audit.
    """
    start_date, end_date = cycle_range(closing_day, year, month)
    cycle_days = (end_date - start_date).days + 1

    query = select(DailyResult).where(
        DailyResult.tenant_id == tenant_id,
        DailyResult.user_id == user_id,
        DailyResult.date >= start_date,
        DailyResult.date <= end_date,
    )
    if attribute_value_id:
        query = query.where(DailyResult.attribute_value_id == attribute_value_id)
    rows = list(db.scalars(query.order_by(DailyResult.date)).all())

    by_indicator: dict[int, list[DailyResult]] = {}
    for row in rows:
        by_indicator.setdefault(row.indicator_id, []).append(row)

    if not by_indicator:
        return {"data": {"results": []}}

    indicators = {
        ind.id: ind
        for ind in db.scalars(
            select(Indicator).where(Indicator.tenant_id == tenant_id, Indicator.id.in_(by_indicator.keys()))
        ).all()
    }

    results = []
    for indicator_id, day_rows in by_indicator.items():
        indicator = indicators.get(indicator_id)
        if indicator is None or not indicator.active:
            continue

        tiers = get_active_tiers(db, tenant_id, indicator_id)
        per_day_max = (indicator.max_coins / cycle_days) if cycle_days else 0.0

        day_entries = []
        total_earned = 0.0
        total_max = 0.0
        total_original_result = 0.0
        total_original_goal = 0.0

        for row in day_rows:
            norm = normalize(indicator, row.original_result, row.original_goal)
            tier = determine_tier(tiers, norm.hit)
            earned = compute_earned(per_day_max, tier)

            row.result, row.goal, row.hit = norm.result, norm.goal, norm.hit
            row.tier_index = tier.tier_index if tier else None
            row.earned = earned
            row.max_to_earn = per_day_max

            total_earned += earned
            total_max += per_day_max
            total_original_result += row.original_result
            total_original_goal += row.original_goal

            day_entries.append(
                {
                    "date": row.date.isoformat(),
                    "result": {
                        "resultFormated": format_value(norm.result, indicator.format, indicator.decimal_places),
                        "goalFormated": format_value(norm.goal, indicator.format, indicator.decimal_places),
                        "hit": norm.hit,
                        "result": norm.result,
                        "goal": norm.goal,
                    },
                    "earned": earned,
                    "maxToEarn": per_day_max,
                    "groupIndex": tier.tier_index if tier else None,
                }
            )

        agg_norm = normalize(indicator, total_original_result, total_original_goal)
        agg_tier = determine_tier(tiers, agg_norm.hit)

        results.append(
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
                "lastDate": day_rows[-1].date.isoformat(),
                "days": day_entries,
            }
        )

    db.commit()
    results.sort(key=lambda r: r["maxToEarn"], reverse=True)
    return {"data": {"results": results}}
