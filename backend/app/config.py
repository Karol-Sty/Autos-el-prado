"""
config.py

Configuración central de la aplicación.
"""

from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Configuración de la app cargada desde .env o variables de entorno."""

    # ── Base de datos ────────────────────────────────────────
    db_host:     str
    db_port:     int
    db_name:     str
    db_user:     str
    db_password: str

    # ── JWT ──────────────────────────────────────────────────
    secret_key:                   str
    algorithm:                    str
    access_token_expire_minutes:  int
    refresh_token_expire_days:    int = 7   

    # ── Rate limiting ────────────────────────────────────────
    login_rate_limit: str = "5/minute"      

    # ── App ──────────────────────────────────────────────────
    app_name:        str
    app_env:         str
    allowed_origins: str

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
    )

    @property
    def database_url(self) -> str:
        """Construye la URL de conexión para SQLAlchemy."""
        return (
            f"mysql+pymysql://{self.db_user}:{self.db_password}"
            f"@{self.db_host}:{self.db_port}/{self.db_name}"
            f"?charset=utf8mb4"
        )

    @property
    def origins_list(self) -> list[str]:
        """Convierte el string de orígenes en lista para CORS."""
        return [o.strip() for o in self.allowed_origins.split(",")]


@lru_cache
def get_settings() -> Settings:
    """Retorna la instancia de Settings cacheada. El .env se lee una sola vez."""
    return Settings()
