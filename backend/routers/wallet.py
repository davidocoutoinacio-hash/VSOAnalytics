from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session

from core.database import get_db
from core.deps import get_current_user
from models.user import User
from services.wallet import current_balance, ledger_for_month

router = APIRouter(prefix="/wallet", tags=["wallet"])


class BalanceOut(BaseModel):
    balance: int


@router.get("/balance", response_model=BalanceOut)
def get_balance(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> BalanceOut:
    return BalanceOut(balance=current_balance(db, user.tenant_id, user.id))


@router.get("/ledger")
def get_ledger(
    year: int = Query(...),
    month: int = Query(...),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    return ledger_for_month(db, user.tenant_id, user.id, year, month)
