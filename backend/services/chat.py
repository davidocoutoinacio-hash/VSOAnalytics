from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from models.chat import Conversation
from models.user import User


def get_or_create_support_conversation(db: Session, tenant_id, user: User) -> Conversation:
    """Employees chat with their immediate manager if set, else the tenant's first admin --
    mirrors a common chatPermissions.parentImmediate concept without needing a
    full org-wide messaging system."""
    counterpart_id = user.parent_immediate_user_id
    if counterpart_id is None:
        admin = db.scalar(
            select(User).where(User.tenant_id == tenant_id, User.role == "tenant_admin", User.id != user.id)
        )
        counterpart_id = admin.id if admin else user.id  # fallback: self-conversation if no one else exists

    existing = db.scalar(
        select(Conversation).where(
            Conversation.tenant_id == tenant_id,
            or_(
                (Conversation.user_a_id == user.id) & (Conversation.user_b_id == counterpart_id),
                (Conversation.user_a_id == counterpart_id) & (Conversation.user_b_id == user.id),
            ),
        )
    )
    if existing is not None:
        return existing

    conversation = Conversation(tenant_id=tenant_id, user_a_id=user.id, user_b_id=counterpart_id)
    db.add(conversation)
    db.commit()
    db.refresh(conversation)
    return conversation
