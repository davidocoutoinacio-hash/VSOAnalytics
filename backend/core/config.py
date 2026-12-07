import base64
from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

# Caminho absoluto: env_file=".env" resolveria relativo ao cwd do processo no momento em que
# Settings() é instanciado, e como o backend roda com cwd=backend/ (sem .env local), isso
# silenciosamente carregava zero variáveis e caía nos defaults da classe -- só nunca foi notado
# porque os defaults coincidiam com os valores do .env da raiz até o OPENROUTER_API_KEY.
_ROOT_ENV_FILE = Path(__file__).resolve().parent.parent.parent / ".env"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=str(_ROOT_ENV_FILE), extra="ignore")

    database_url: str = "postgresql+psycopg://vora:vora@localhost:5432/vora"
    redis_url: str = "redis://localhost:6379/0"
    jwt_secret: str = "change-me-in-production"  # legado -- HS256 não é mais usado, ver jwt_* abaixo
    jwt_algorithm: str = "RS256"
    jwt_expire_minutes: int = 480
    allowed_origins: str = "http://localhost:3000"

    # Fase 5 -- assinatura RS256 do JWT: só o Vora guarda a chave privada; qualquer outro
    # serviço no ecossistema (outro serviço interno, futuros) valida com a chave pública via
    # GET /auth/.well-known/jwks.json, sem nunca precisar de um segredo compartilhado.
    jwt_private_key_b64: str = ""
    jwt_public_key_b64: str = ""
    jwt_kid: str = "vora-2026-07"

    @property
    def jwt_private_key(self) -> str:
        return base64.b64decode(self.jwt_private_key_b64).decode() if self.jwt_private_key_b64 else ""

    @property
    def jwt_public_key(self) -> str:
        return base64.b64decode(self.jwt_public_key_b64).decode() if self.jwt_public_key_b64 else ""

    # Assistente de IA (backend/rag/) -- LLM. Provider escolhido globalmente via LLM_PROVIDER
    # ("openrouter" | "deepseek") -- os dois expõem uma API compatível com o client `openai`,
    # só muda base_url/api_key/model, então o motor (rag/llm_engine.py) não precisa de um
    # branch por provider, só de saber qual tripla usar.
    llm_provider: str = "openrouter"  # openrouter | deepseek

    openrouter_api_key: str = ""
    openrouter_base_url: str = "https://openrouter.ai/api/v1"
    openrouter_model: str = "openai/gpt-oss-120b"

    deepseek_api_key: str = ""
    deepseek_base_url: str = "https://api.deepseek.com"
    deepseek_model: str = "deepseek-chat"

    @property
    def llm_base_url(self) -> str:
        return self.deepseek_base_url if self.llm_provider == "deepseek" else self.openrouter_base_url

    @property
    def llm_api_key(self) -> str:
        return self.deepseek_api_key if self.llm_provider == "deepseek" else self.openrouter_api_key

    @property
    def llm_model(self) -> str:
        return self.deepseek_model if self.llm_provider == "deepseek" else self.openrouter_model


@lru_cache
def get_settings() -> Settings:
    return Settings()
