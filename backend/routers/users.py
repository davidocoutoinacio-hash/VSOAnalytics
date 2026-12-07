import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from core.database import get_db
from core.deps import require_tenant_admin
from core.security import hash_password
from models.user import ROLES, User
from services import audit

router = APIRouter(prefix="/employees", tags=["employees"])


class EmployeeIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8)
    name: str = Field(min_length=1)
    nickname: str | None = None
    identification: str | None = None
    role: str = "employee"
    hierarchy_level_id: int | None = None
    parent_immediate_user_id: str | None = None


class EmployeeOut(BaseModel):
    id: str
    email: str
    name: str
    nickname: str | None
    identification: str | None
    role: str
    active: bool


def _to_out(u: User) -> EmployeeOut:
    return EmployeeOut(
        id=str(u.id), email=u.email, name=u.name, nickname=u.nickname,
        identification=u.identification, role=u.role, active=u.active,
    )


@router.get("", response_model=list[EmployeeOut])
def list_employees(
    admin: User = Depends(require_tenant_admin), db: Session = Depends(get_db)
) -> list[EmployeeOut]:
    rows = db.scalars(select(User).where(User.tenant_id == admin.tenant_id).order_by(User.name)).all()
    return [_to_out(r) for r in rows]


@router.post("", response_model=EmployeeOut, status_code=status.HTTP_201_CREATED)
def create_employee(
    body: EmployeeIn, admin: User = Depends(require_tenant_admin), db: Session = Depends(get_db)
) -> EmployeeOut:
    if body.role not in ROLES:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, f"role inválido: {body.role}")
    existing = db.scalar(select(User).where(User.tenant_id == admin.tenant_id, User.email == body.email))
    if existing is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, "Já existe um funcionário com esse e-mail")

    employee = User(
        tenant_id=admin.tenant_id,
        email=body.email,
        password_hash=hash_password(body.password),
        name=body.name,
        nickname=body.nickname,
        identification=body.identification,
        role=body.role,
        hierarchy_level_id=body.hierarchy_level_id,
        parent_immediate_user_id=uuid.UUID(body.parent_immediate_user_id) if body.parent_immediate_user_id else None,
    )
    db.add(employee)
    db.commit()
    db.refresh(employee)
    audit.log(db, admin.tenant_id, admin.id, "employee.create", {"employee_id": str(employee.id)})
    return _to_out(employee)


@router.delete("/{employee_id}", status_code=status.HTTP_204_NO_CONTENT)
def deactivate_employee(
    employee_id: str, admin: User = Depends(require_tenant_admin), db: Session = Depends(get_db)
) -> None:
    employee = db.scalar(
        select(User).where(User.id == uuid.UUID(employee_id), User.tenant_id == admin.tenant_id)
    )
    if employee is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Funcionário não encontrado")
    employee.active = False  # soft delete: never hard-delete a user with historical daily_results
    db.commit()
    audit.log(db, admin.tenant_id, admin.id, "employee.deactivate", {"employee_id": employee_id})
