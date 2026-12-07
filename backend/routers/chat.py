from datetime import datetime, timezone

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from core.database import get_db
from core.deps import get_current_user
from models.chat import Conversation, Message
from models.user import User
from services.chat import get_or_create_support_conversation

router = APIRouter(prefix="/chat", tags=["chat"])


class MessageOut(BaseModel):
    id: int
    sender_user_id: str
    is_mine: bool
    body: str
    created_at: str


class ConversationOut(BaseModel):
    id: str
    counterpart_name: str
    messages: list[MessageOut]


class SendMessageIn(BaseModel):
    body: str


@router.get("/conversation", response_model=ConversationOut)
def get_conversation(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> ConversationOut:
    conversation = get_or_create_support_conversation(db, user.tenant_id, user)
    counterpart_id = conversation.user_b_id if conversation.user_a_id == user.id else conversation.user_a_id
    counterpart = db.get(User, counterpart_id)

    messages = db.scalars(
        select(Message).where(Message.conversation_id == conversation.id).order_by(Message.created_at)
    ).all()

    return ConversationOut(
        id=str(conversation.id),
        counterpart_name=counterpart.name if counterpart else "Suporte",
        messages=[
            MessageOut(
                id=m.id, sender_user_id=str(m.sender_user_id), is_mine=m.sender_user_id == user.id,
                body=m.body, created_at=m.created_at.isoformat(),
            )
            for m in messages
        ],
    )


@router.post("/conversation/messages", response_model=MessageOut)
def send_message(
    body: SendMessageIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> MessageOut:
    conversation = get_or_create_support_conversation(db, user.tenant_id, user)
    message = Message(tenant_id=user.tenant_id, conversation_id=conversation.id, sender_user_id=user.id, body=body.body)
    db.add(message)
    conversation.last_message_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(message)
    return MessageOut(
        id=message.id, sender_user_id=str(message.sender_user_id), is_mine=True,
        body=message.body, created_at=message.created_at.isoformat(),
    )
