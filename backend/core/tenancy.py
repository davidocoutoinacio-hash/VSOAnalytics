"""Request-scoped current-tenant context used by the ORM-level isolation guard in database.py.

Set by core.deps.get_current_user for every authenticated request. Left unset for the handful of
pre-auth routes (login, onboarding signup) -- those rely on explicit query filters (layer 2 of the
tenant-isolation design), since there is no "current tenant" yet at that point in the request.
"""

from contextvars import ContextVar
from typing import Optional
from uuid import UUID

_current_tenant_id: ContextVar[Optional[UUID]] = ContextVar("_current_tenant_id", default=None)


def set_current_tenant(tenant_id: Optional[UUID]) -> None:
    _current_tenant_id.set(tenant_id)


def get_current_tenant() -> Optional[UUID]:
    return _current_tenant_id.get()
