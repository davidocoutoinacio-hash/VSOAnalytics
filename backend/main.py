import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

import models  # noqa: F401 -- registers all mapped classes on Base.metadata before create_all
from core.config import get_settings
from core.database import Base, engine
from routers import (
    admin_knowledge,
    admin_products,
    assistant,
    attributes,
    audit,
    auth,
    chat,
    guide,
    hierarchy,
    indicators,
    ingestion_apikeys,
    ingestion_csv,
    ingestion_manual,
    marketplace,
    notifications,
    onboarding,
    profile,
    public_ingestion,
    results,
    team,
    tenants,
    tiers,
    tips,
    users,
    wallet,
)

logger = logging.getLogger("vora")
settings = get_settings()

# Incremental schema changes go here as the product evolves (no Alembic, mirrors the sibling
# project's convention). Each statement runs independently so one failure doesn't block boot.
_MIGRATIONS: list[str] = [
    "ALTER TABLE users ADD COLUMN IF NOT EXISTS birthday DATE",
    "ALTER TABLE users ADD COLUMN IF NOT EXISTS bio TEXT",
    "ALTER TABLE users ADD COLUMN IF NOT EXISTS angel_friend_opt_out BOOLEAN DEFAULT FALSE",
    "ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_url TEXT",
    "ALTER TABLE tenants ADD COLUMN IF NOT EXISTS assistant_name TEXT DEFAULT 'Sandrinho o Analista'",
    "ALTER TABLE tenants ADD COLUMN IF NOT EXISTS persona_blurb TEXT",
    "ALTER TABLE assistant_sessions ADD COLUMN IF NOT EXISTS rag_state JSONB DEFAULT '{}'::jsonb",
    "ALTER TABLE assistant_messages ADD COLUMN IF NOT EXISTS rating TEXT",
]


def _run_migrations() -> None:
    Base.metadata.create_all(bind=engine)
    with engine.begin() as conn:
        for statement in _MIGRATIONS:
            try:
                conn.execute(text(statement))
            except Exception:
                logger.exception("Migration statement failed, continuing: %s", statement)


@asynccontextmanager
async def lifespan(app: FastAPI):
    _run_migrations()
    yield


app = FastAPI(title="VSO Analytics API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in settings.allowed_origins.split(",") if o.strip()],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health() -> dict:
    return {"status": "ok"}


app.include_router(auth.router)
app.include_router(onboarding.router)
app.include_router(tenants.router)
app.include_router(users.router)
app.include_router(hierarchy.router)
app.include_router(attributes.router)
app.include_router(indicators.router)
app.include_router(tiers.router)
app.include_router(results.router)
app.include_router(ingestion_manual.router)
app.include_router(ingestion_csv.router)
app.include_router(ingestion_apikeys.router)
app.include_router(public_ingestion.router)
app.include_router(audit.router)
app.include_router(profile.router)
app.include_router(wallet.router)
app.include_router(marketplace.router)
app.include_router(admin_products.router)
app.include_router(notifications.router)
app.include_router(tips.router)
app.include_router(guide.router)
app.include_router(chat.router)
app.include_router(assistant.router)
app.include_router(admin_knowledge.router)
app.include_router(team.router)
