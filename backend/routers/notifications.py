import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from core.database import get_db
from core.deps import get_current_user
from models.notification import Notification
from models.user import User

router = APIRouter(prefix="/notifications", tags=["notifications"])


class NotificationOut(BaseModel):
    id: str
    category: str
    title: str
    message: str
    read: bool
    created_at: str


def _to_out(n: Notification) -> NotificationOut:
    return NotificationOut(
        id=str(n.id), category=n.category, title=n.title, message=n.message, read=n.read,
        created_at=n.created_at.isoformat(),
    )


@router.get("", response_model=list[NotificationOut])
def list_notifications(
    limit: int = Query(default=30, le=100),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[NotificationOut]:
    rows = db.scalars(
        select(Notification)
        .where(Notification.tenant_id == user.tenant_id, Notification.user_id == user.id)
        .order_by(Notification.created_at.desc())
        .limit(limit)
    ).all()
    return [_to_out(n) for n in rows]


@router.get("/unread-count")
def unread_count(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> dict:
    count = db.scalar(
        select(func.count()).select_from(Notification).where(
            Notification.tenant_id == user.tenant_id, Notification.user_id == user.id, Notification.read.is_(False)
        )
    )
    return {"count": count or 0}


@router.put("/{notification_id}/read", status_code=status.HTTP_204_NO_CONTENT)
def mark_read(
    notification_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> None:
    notification = db.scalar(
        select(Notification).where(
            Notification.id == uuid.UUID(notification_id),
            Notification.tenant_id == user.tenant_id,
            Notification.user_id == user.id,
        )
    )
    if notification is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Notificação não encontrada")
    notification.read = True
    db.commit()
