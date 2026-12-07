"""Regression tests pinned against sample data from the design notes and
the design notes. These validate the `legacy_factor` normalizer (marked experimental) and the
`simple_ratio` default, plus cycle math and tier lookup -- not full HTTP integration."""

import sys
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from models.indicator import FORMAT_INTEGER, FORMAT_PERCENTAGE, Indicator, IndicatorTier
from services.calculation import cycle_for_date, cycle_range, determine_tier, normalize


def test_cycle_range_matches_closing_day_25():
    # the design notes: closing_day=25 -> cycle of July 2026 is 2026-06-26..2026-07-25
    start, end = cycle_range(closing_day=25, year=2026, month=7)
    assert start == date(2026, 6, 26)
    assert end == date(2026, 7, 25)


def test_cycle_for_date_boundary():
    # day > closing_day belongs to NEXT month's cycle
    assert cycle_for_date(25, date(2026, 7, 26)) == (2026, 8)
    assert cycle_for_date(25, date(2026, 7, 25)) == (2026, 7)
    assert cycle_for_date(25, date(2026, 12, 26)) == (2027, 1)


def test_legacy_factor_percentage_matches_csat_sample():
    # the design notes: Csat (pct, f=[219,5,5,5]), originalResult=209, originalGoal=4.6
    # -> result=0.954, goal=0.92, hit=1.037
    indicator = Indicator(
        name="Csat",
        format=FORMAT_PERCENTAGE,
        normalization_strategy="legacy_factor",
        factor_f0=219,
        factor_f1=5,
        factor_f2=5,
        factor_f3=5,
    )
    norm = normalize(indicator, original_result=209, original_goal=4.6)
    assert round(norm.result, 3) == 0.954
    assert round(norm.goal, 2) == 0.92
    assert round(norm.hit, 3) == 1.037


def test_legacy_factor_percentage_matches_rpc_sample():
    # the design notes: RPC (pct, f=[229,5,5,5]), originalResult=179, originalGoal=4.1 -> hit=0.953
    indicator = Indicator(
        name="RPC", format=FORMAT_PERCENTAGE, normalization_strategy="legacy_factor",
        factor_f0=229, factor_f1=5, factor_f2=5, factor_f3=5,
    )
    norm = normalize(indicator, original_result=179, original_goal=4.1)
    assert round(norm.hit, 3) == 0.953


def test_legacy_factor_integer_matches_performance_sample():
    # the design notes: Performance (int, f=[348,5,5,5]), originalResult=410, originalGoal=500
    # -> result=82, goal=69.6, hit=1.178
    indicator = Indicator(
        name="Performance", format=FORMAT_INTEGER, normalization_strategy="legacy_factor",
        factor_f0=348, factor_f1=5, factor_f2=5, factor_f3=5,
    )
    norm = normalize(indicator, original_result=410, original_goal=500)
    assert round(norm.result, 1) == 82.0
    assert round(norm.goal, 1) == 69.6
    assert round(norm.hit, 3) == 1.178


def test_simple_ratio_default():
    indicator = Indicator(name="Qualquer", format=FORMAT_INTEGER, normalization_strategy="simple_ratio")
    norm = normalize(indicator, original_result=41, original_goal=60)
    assert norm.result == 41
    assert norm.goal == 60
    assert round(norm.hit, 4) == round(41 / 60, 4)


def test_determine_tier_reproduces_reference_bands():
    # the design notes: G1 >=90, G2 65-89.99, G3 50-64.99, G4 <50 (percentage points)
    tiers = [
        IndicatorTier(tier_index=0, label="G1", color_hex="#01A9DA", hit_min=90, hit_max=99999, earn_rate=0.8),
        IndicatorTier(tier_index=1, label="G2", color_hex="#48BC00", hit_min=65, hit_max=89.99, earn_rate=0.68),
        IndicatorTier(tier_index=2, label="G3", color_hex="#FBB229", hit_min=50, hit_max=64.99, earn_rate=0.33),
        IndicatorTier(tier_index=3, label="G4", color_hex="#D84C1B", hit_min=0, hit_max=49.99, earn_rate=0.0),
    ]
    # the design notes: overall pct 61.33% -> Águia (G3, tier_index=2)
    tier = determine_tier(tiers, hit=0.6133)
    assert tier.tier_index == 2

    tier = determine_tier(tiers, hit=1.037)  # Csat sample, well above 90%
    assert tier.tier_index == 0


if __name__ == "__main__":
    import pytest

    raise SystemExit(pytest.main([__file__, "-v"]))
