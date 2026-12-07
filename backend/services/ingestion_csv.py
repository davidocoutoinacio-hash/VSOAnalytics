"""CSV bulk-import for daily_results. Row-level logic lives in services/ingestion_common.py
(shared with the public ingestion API); this module just handles the CSV-specific framing."""

import csv
import io
from datetime import date, datetime

from sqlalchemy.orm import Session

from models.ingestion import IngestionBatch
from models.tenant import Tenant
from services.ingestion_common import REQUIRED_FIELDS, process_rows

OPTIONAL_COLUMNS = ["attribute_value"]


class CsvFormatError(Exception):
    pass


def build_template(indicator_names: list[str]) -> str:
    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow(REQUIRED_FIELDS + OPTIONAL_COLUMNS)
    for name in indicator_names[:3] or ["Performance"]:
        writer.writerow(["1-000001", name, date.today().isoformat(), "80", "100", ""])
    return buffer.getvalue()


def process_csv(db: Session, tenant: Tenant, batch: IngestionBatch, raw_bytes: bytes) -> None:
    """Parses and upserts rows, tolerating partial failure. Mutates `batch` in place with final
    counts/status."""
    try:
        text = raw_bytes.decode("utf-8-sig")
    except UnicodeDecodeError as exc:
        raise CsvFormatError("Arquivo não está em UTF-8") from exc

    reader = csv.DictReader(io.StringIO(text))
    if reader.fieldnames is None or not set(REQUIRED_FIELDS).issubset(set(reader.fieldnames)):
        raise CsvFormatError(f"Cabeçalho deve conter as colunas: {', '.join(REQUIRED_FIELDS)}")

    rows = list(reader)
    success_count, error_count, errors = process_rows(db, tenant, batch, rows, source="csv_import")

    batch.row_count = len(rows)
    batch.success_count = success_count
    batch.error_count = error_count
    batch.error_log = {"errors": errors[:200]}
    batch.status = "failed" if success_count == 0 and error_count > 0 else "completed"
    batch.completed_at = datetime.utcnow()
    db.commit()
