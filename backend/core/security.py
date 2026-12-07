import hashlib
import secrets
from datetime import datetime, timedelta, timezone
from typing import Any

import bcrypt
from jose import JWTError, jwt
from jose import jwk as jose_jwk

from core.config import get_settings

settings = get_settings()

# Used directly instead of passlib.CryptContext: passlib's bcrypt backend self-test
# (detect_wrap_bug) is broken against bcrypt>=4.1 (unmaintained passlib, actively maintained
# bcrypt package) -- calling the bcrypt library directly sidesteps that entirely.
_BCRYPT_MAX_BYTES = 72


def hash_password(password: str) -> str:
    truncated = password.encode("utf-8")[:_BCRYPT_MAX_BYTES]
    return bcrypt.hashpw(truncated, bcrypt.gensalt()).decode("utf-8")


def verify_password(password: str, password_hash: str) -> bool:
    truncated = password.encode("utf-8")[:_BCRYPT_MAX_BYTES]
    return bcrypt.checkpw(truncated, password_hash.encode("utf-8"))


def create_access_token(*, user_id: str, tenant_id: str, role: str) -> str:
    """RS256: só o Vora assina (chave privada nunca sai daqui). Qualquer outro serviço do
    ecossistema (outro serviço interno, futuros) valida com a chave pública -- ver GET
    /auth/.well-known/jwks.json -- sem nunca precisar de um segredo compartilhado."""
    expire = datetime.now(timezone.utc) + timedelta(minutes=settings.jwt_expire_minutes)
    payload = {"sub": user_id, "tid": tenant_id, "role": role, "exp": expire}
    return jwt.encode(
        payload, settings.jwt_private_key, algorithm=settings.jwt_algorithm,
        headers={"kid": settings.jwt_kid},
    )


def decode_access_token(token: str) -> dict[str, Any]:
    try:
        return jwt.decode(token, settings.jwt_public_key, algorithms=[settings.jwt_algorithm])
    except JWTError as exc:
        raise ValueError("invalid token") from exc


def get_jwks() -> dict[str, Any]:
    """Documento JWKS público (ver GET /auth/.well-known/jwks.json) -- o formato padrão que
    qualquer biblioteca OIDC/JWT já sabe consumir, incluindo um Keycloak futuro se um dia
    substituir esse endpoint. Só expõe a chave pública; a privada nunca passa por aqui."""
    key = jose_jwk.construct(settings.jwt_public_key, algorithm=settings.jwt_algorithm)
    jwk_dict = key.to_dict()
    jwk_dict["kid"] = settings.jwt_kid
    jwk_dict["use"] = "sig"
    return {"keys": [jwk_dict]}


def generate_api_key() -> tuple[str, str, str]:
    """Returns (raw_key, prefix, hash). Raw key is shown to the admin exactly once; only the
    hash is persisted. sha256 (not bcrypt) is appropriate here -- this is a high-entropy random
    token, not a human-memorable password, so there's no offline-guessing risk to slow down."""
    raw_key = f"vora_live_{secrets.token_urlsafe(32)}"
    prefix = raw_key[:16]
    key_hash = hashlib.sha256(raw_key.encode("utf-8")).hexdigest()
    return raw_key, prefix, key_hash


def hash_api_key(raw_key: str) -> str:
    return hashlib.sha256(raw_key.encode("utf-8")).hexdigest()
