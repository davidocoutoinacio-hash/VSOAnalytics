import uuid

from sqlalchemy import ForeignKey, create_engine, event
from sqlalchemy.dialects.postgresql import UUID as PGUUID
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column, sessionmaker, with_loader_criteria

from core.config import get_settings
from core.tenancy import get_current_tenant

settings = get_settings()

engine = create_engine(settings.database_url, pool_pre_ping=True)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


class Base(DeclarativeBase):
    pass


class TenantScopedMixin:
    """Mix into every tenant-owned model. Combined with the `do_orm_execute` guard below, this
    makes tenant filtering automatic (defense in depth) on top of the explicit `tenant_id ==` filter
    every service/router is still expected to write. See the design notes for why both layers exist:
    a forgotten explicit filter must not be able to leak another tenant's rows.
    """

    tenant_id: Mapped[uuid.UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("tenants.id"), nullable=False, index=True
    )


@event.listens_for(Session, "do_orm_execute")
def _apply_tenant_isolation(execute_state):
    if not execute_state.is_select:
        return
    tenant_id = get_current_tenant()
    if tenant_id is None:
        # No tenant in context (pre-auth routes like login/onboarding). Those routes never touch
        # TenantScopedMixin tables without an explicit filter already in the query, so this is safe.
        return
    execute_state.statement = execute_state.statement.options(
        with_loader_criteria(
            TenantScopedMixin,
            lambda cls: cls.tenant_id == tenant_id,
            include_aliases=True,
        )
    )


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
