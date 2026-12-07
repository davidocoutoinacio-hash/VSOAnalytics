import uuid
from datetime import date, datetime

from sqlalchemy import ForeignKey, UniqueConstraint
from sqlalchemy.dialects.postgresql import UUID as PGUUID
from sqlalchemy.orm import Mapped, mapped_column
from sqlalchemy.sql import func

from core.database import Base, TenantScopedMixin

ROLES = ("employee", "manager", "tenant_admin")


class HierarchyLevel(Base, TenantScopedMixin):
    __tablename__ = "hierarchy_levels"
    __table_args__ = (UniqueConstraint("tenant_id", "name"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str]
    weight: Mapped[int] = mapped_column(default=1)


class User(Base, TenantScopedMixin):
    __tablename__ = "users"
    __table_args__ = (
        UniqueConstraint("tenant_id", "email"),
        UniqueConstraint("tenant_id", "identification"),
    )

    id: Mapped[uuid.UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    email: Mapped[str]
    password_hash: Mapped[str]
    name: Mapped[str]
    nickname: Mapped[str | None]
    identification: Mapped[str | None]
    role: Mapped[str] = mapped_column(default="employee")  # employee | manager | tenant_admin

    hierarchy_level_id: Mapped[int | None] = mapped_column(ForeignKey("hierarchy_levels.id"))
    parent_immediate_user_id: Mapped[uuid.UUID | None] = mapped_column(PGUUID(as_uuid=True), ForeignKey("users.id"))

    birthday: Mapped[date | None]
    bio: Mapped[str | None]
    avatar_url: Mapped[str | None]
    angel_friend_opt_out: Mapped[bool] = mapped_column(default=False)

    active: Mapped[bool] = mapped_column(default=True)
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())


class UserParent(Base, TenantScopedMixin):
    """Flattened hierarchy chain (generalizes the source platform's User.hierarchy.parents[])."""

    __tablename__ = "user_parents"

    user_id: Mapped[uuid.UUID] = mapped_column(PGUUID(as_uuid=True), ForeignKey("users.id"), primary_key=True)
    parent_user_id: Mapped[uuid.UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("users.id"), primary_key=True
    )
    depth: Mapped[int]
