"""Row-level upsert logic shared by CSV import (services/ingestion_csv.py) and the public
ingestion API (services/ingestion_api.py) -- both ultimately write the same daily_results rows
from the same {identification, indicator_name, date, original_result, original_goal,
attribute_value?} shape, just sourced differently (file vs JSON body)."""

from datetime import date, datetime

from sqlalchemy import select
from sqlalchemy.orm import Session

from models.attribute import AttributeValue
from models.indicator import Indicator
from models.ingestion import IngestionBatch
from models.result import DailyResult
from models.tenant import Tenant
from models.user import User
from services.cycle_cache import invalidate_if_closed

REQUIRED_FIELDS = ["identification", "indicator_name", "date", "original_result", "original_goal"]


def process_rows(
    db: Session, tenant: Tenant, batch: IngestionBatch, rows: list[dict], source: str
) -> tuple[int, int, list[dict]]:
    """Upserts each row, tolerating partial failure. Returns (success_count, error_count, errors).
    Does NOT commit `batch`'s final status -- callers own that, since CSV and API paths differ
    slightly in status semantics (e.g. the API always fully succeeds-or-fails per call)."""
    errors: list[dict] = []
    success_count = 0
    touched_user_dates: set[tuple] = set()

    user_cache: dict[str, User | None] = {}
    indicator_cache: dict[str, Indicator | None] = {}

    for idx, row in enumerate(rows, start=1):
        try:
            identification = str(row.get("identification") or "").strip()
            indicator_name = str(row.get("indicator_name") or "").strip()
            date_str = str(row.get("date") or "").strip()
            original_result = float(row.get("original_result"))
            original_goal = float(row.get("original_goal"))
            attribute_value_text = (row.get("attribute_value") or "").strip() or None

            if identification not in user_cache:
                user_cache[identification] = db.scalar(
                    select(User).where(User.tenant_id == tenant.id, User.identification == identification)
                )
            user = user_cache[identification]
            if user is None:
                raise ValueError(f"usuário com identification='{identification}' não encontrado")

            if indicator_name not in indicator_cache:
                indicator_cache[indicator_name] = db.scalar(
                    select(Indicator).where(Indicator.tenant_id == tenant.id, Indicator.name == indicator_name)
                )
            indicator = indicator_cache[indicator_name]
            if indicator is None:
                raise ValueError(f"indicador '{indicator_name}' não encontrado")

            row_date = datetime.strptime(date_str, "%Y-%m-%d").date()

            attribute_value_id = None
            if attribute_value_text:
                attr_value = db.scalar(
                    select(AttributeValue).where(
                        AttributeValue.tenant_id == tenant.id, AttributeValue.value == attribute_value_text
                    )
                )
                if attr_value is None:
                    raise ValueError(f"atributo com value='{attribute_value_text}' não encontrado")
                attribute_value_id = attr_value.id

            existing = db.scalar(
                select(DailyResult).where(
                    DailyResult.tenant_id == tenant.id,
                    DailyResult.user_id == user.id,
                    DailyResult.indicator_id == indicator.id,
                    DailyResult.attribute_value_id == attribute_value_id,
                    DailyResult.date == row_date,
                )
            )
            if existing is not None:
                existing.original_result = original_result
                existing.original_goal = original_goal
                existing.source = source
                existing.ingestion_batch_id = batch.id
            else:
                db.add(
                    DailyResult(
                        tenant_id=tenant.id,
                        user_id=user.id,
                        indicator_id=indicator.id,
                        attribute_value_id=attribute_value_id,
                        date=row_date,
                        original_result=original_result,
                        original_goal=original_goal,
                        source=source,
                        ingestion_batch_id=batch.id,
                    )
                )

            touched_user_dates.add((user.id, row_date))
            success_count += 1
        except Exception as exc:  # noqa: BLE001 -- per-row isolation is the point
            errors.append({"row": idx, "error": str(exc)})

    db.commit()
    for user_id, row_date in touched_user_dates:
        invalidate_if_closed(db, tenant, user_id, row_date)

    return success_count, len(errors), errors
