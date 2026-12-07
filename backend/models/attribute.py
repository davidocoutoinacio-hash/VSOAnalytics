import uuid

from sqlalchemy import ForeignKey, UniqueConstraint
from sqlalchemy.dialects.postgresql import UUID as PGUUID
from sqlalchemy.orm import Mapped, mapped_column

from core.database import Base, TenantScopedMixin


class Attribute(Base, TenantScopedMixin):
    """A grouping dimension type, e.g. 'Time/Operação'."""

    __tablename__ = "attributes"
    __table_args__ = (UniqueConstraint("tenant_id", "name"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str]
    is_primary: Mapped[bool] = mapped_column(default=False)


class AttributeValue(Base, TenantScopedMixin):
    """A picklist value for an Attribute, e.g. name='OPERAÇÃO', value='ATENDIMENTO - INTERMEDIARIO'."""

    __tablename__ = "attribute_values"

    id: Mapped[uuid.UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    attribute_id: Mapped[int] = mapped_column(ForeignKey("attributes.id"))
    name: Mapped[str]
    value: Mapped[str]
    active: Mapped[bool] = mapped_column(default=True)


class UserAttribute(Base, TenantScopedMixin):
    __tablename__ = "user_attributes"

    user_id: Mapped[uuid.UUID] = mapped_column(PGUUID(as_uuid=True), ForeignKey("users.id"), primary_key=True)
    attribute_value_id: Mapped[uuid.UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("attribute_values.id"), primary_key=True
    )
    is_primary: Mapped[bool] = mapped_column(default=False)
    active: Mapped[bool] = mapped_column(default=True)
