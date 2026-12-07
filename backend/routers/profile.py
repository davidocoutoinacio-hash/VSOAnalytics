import base64
from datetime import date

from fastapi import APIRouter, Depends, HTTPException, UploadFile, status
from pydantic import BaseModel
from sqlalchemy.orm import Session

from core.database import get_db
from core.deps import get_current_user
from core.security import hash_password, verify_password
from models.user import User

router = APIRouter(prefix="/profile", tags=["profile"])

_ALLOWED_AVATAR_TYPES = {"image/jpeg": "jpeg", "image/png": "png", "image/webp": "webp"}
_MAX_AVATAR_BYTES = 3 * 1024 * 1024


class ProfileOut(BaseModel):
    name: str
    nickname: str | None
    email: str
    birthday: date | None
    bio: str | None
    avatar_url: str | None
    angel_friend_opt_out: bool


class ProfileUpdate(BaseModel):
    nickname: str | None = None
    bio: str | None = None
    angel_friend_opt_out: bool | None = None


class PasswordChange(BaseModel):
    current_password: str
    new_password: str


def _to_out(user: User) -> ProfileOut:
    return ProfileOut(
        name=user.name,
        nickname=user.nickname,
        email=user.email,
        birthday=user.birthday,
        bio=user.bio,
        avatar_url=user.avatar_url,
        angel_friend_opt_out=user.angel_friend_opt_out,
    )


@router.get("/me", response_model=ProfileOut)
def get_my_profile(user: User = Depends(get_current_user)) -> ProfileOut:
    return _to_out(user)


@router.put("/me", response_model=ProfileOut)
def update_my_profile(
    body: ProfileUpdate, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> ProfileOut:
    for field, value in body.model_dump(exclude_unset=True).items():
        setattr(user, field, value)
    db.commit()
    db.refresh(user)
    return _to_out(user)


@router.put("/me/avatar", response_model=ProfileOut)
async def update_my_avatar(
    file: UploadFile, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> ProfileOut:
    ext = _ALLOWED_AVATAR_TYPES.get(file.content_type or "")
    if not ext:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Formato inválido. Use JPEG, PNG ou WEBP.")
    data = await file.read()
    if len(data) > _MAX_AVATAR_BYTES:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Imagem muito grande (máx. 3MB).")
    user.avatar_url = f"data:{file.content_type};base64,{base64.b64encode(data).decode()}"
    db.commit()
    db.refresh(user)
    return _to_out(user)


@router.delete("/me/avatar", response_model=ProfileOut)
def remove_my_avatar(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> ProfileOut:
    user.avatar_url = None
    db.commit()
    db.refresh(user)
    return _to_out(user)


@router.put("/me/password", status_code=status.HTTP_204_NO_CONTENT)
def change_password(
    body: PasswordChange, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> None:
    if not verify_password(body.current_password, user.password_hash):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Senha atual incorreta")
    if len(body.new_password) < 8:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Nova senha deve ter ao menos 8 caracteres")
    user.password_hash = hash_password(body.new_password)
    db.commit()
