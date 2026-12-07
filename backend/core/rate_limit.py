"""Simple fixed-window rate limiter backed by Redis, fail-open like every other Redis use in this
codebase (a Redis outage must not take down ingestion/login, just remove the rate limit
temporarily). Login-lockout and ip_rate_limit Reused pattern
core/rate_limit.py + routers/auth.py -- the one piece of that codebase's auth backend that was
worth reusing as-is (everything else there is Atendente/supervisor-specific domain logic)."""

import redis as redis_lib
from fastapi import HTTPException, Request, status

from core.config import get_settings

settings = get_settings()
_redis = redis_lib.from_url(settings.redis_url)

LOGIN_MAX_FAILURES = 10
LOGIN_LOCKOUT_SECONDS = 900  # 15 minutes


def check_rate_limit(key: str, *, limit: int, window_seconds: int) -> bool:
    """Returns True if the call is allowed, False if the limit was exceeded."""
    try:
        current = _redis.incr(key)
        if current == 1:
            _redis.expire(key, window_seconds)
        return current <= limit
    except redis_lib.RedisError:
        return True


def check_login_lockout(key: str) -> None:
    """Raises 429 if `key` (e.g. "tenant_slug:email") has LOGIN_MAX_FAILURES+ recent failures."""
    try:
        count = _redis.get(f"login_fail:{key}")
        if count and int(count) >= LOGIN_MAX_FAILURES:
            raise HTTPException(
                status.HTTP_429_TOO_MANY_REQUESTS,
                "Muitas tentativas de login. Aguarde 15 minutos.",
                headers={"Retry-After": str(LOGIN_LOCKOUT_SECONDS)},
            )
    except redis_lib.RedisError:
        pass


def register_login_failure(key: str) -> None:
    try:
        pipe = _redis.pipeline()
        pipe.incr(f"login_fail:{key}")
        pipe.expire(f"login_fail:{key}", LOGIN_LOCKOUT_SECONDS)
        pipe.execute()
    except redis_lib.RedisError:
        pass


def clear_login_failures(key: str) -> None:
    try:
        _redis.delete(f"login_fail:{key}")
    except redis_lib.RedisError:
        pass


def _client_ip(request: Request) -> str:
    forwarded = request.headers.get("X-Forwarded-For", "").split(",")[0].strip()
    return forwarded or (request.client.host if request.client else "unknown")


def ip_rate_limit(max_calls: int, window_seconds: int):
    """FastAPI dependency factory: rate-limits an unauthenticated endpoint per client IP (e.g.
    onboarding signup, to stop automated account-creation abuse)."""

    def _dep(request: Request) -> None:
        key = f"rl_ip:{request.url.path}:{_client_ip(request)}"
        if not check_rate_limit(key, limit=max_calls, window_seconds=window_seconds):
            raise HTTPException(
                status.HTTP_429_TOO_MANY_REQUESTS,
                "Muitas requisições. Tente novamente mais tarde.",
                headers={"Retry-After": str(window_seconds)},
            )

    return _dep
