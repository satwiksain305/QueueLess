import os
from dataclasses import dataclass
from pathlib import Path
from urllib.parse import urlsplit

from dotenv import dotenv_values

ENV_FILE = Path(__file__).resolve().parents[1] / ".env"


def _setting(name: str, default: str = "") -> str:
    file_value = dotenv_values(ENV_FILE).get(name)
    return os.environ.get(name, str(file_value) if file_value is not None else default).strip()


@dataclass(frozen=True)
class Settings:
    cors_origins: tuple[str, ...]
    supabase_url: str
    supabase_publishable_key: str
    supabase_jwt_secret: str
    database_url: str
    migration_database_url: str
    database_sslrootcert: str

    @property
    def supabase_issuer(self) -> str:
        return f"{self.supabase_url.rstrip('/')}/auth/v1"

    @property
    def supabase_jwks_url(self) -> str:
        return f"{self.supabase_issuer}/.well-known/jwks.json"


def get_settings() -> Settings:
    origins = _setting("QUEUELESS_CORS_ORIGINS", "http://127.0.0.1:5173,http://localhost:5173")
    supabase_url = _setting("QUEUELESS_SUPABASE_URL").rstrip("/")
    if supabase_url and not valid_origin(supabase_url, https_only=True):
        raise ValueError("QUEUELESS_SUPABASE_URL must be an HTTPS origin.")
    return Settings(
        cors_origins=tuple(origin.strip() for origin in origins.split(",") if origin.strip()),
        supabase_url=supabase_url,
        supabase_publishable_key=_setting("QUEUELESS_SUPABASE_PUBLISHABLE_KEY"),
        supabase_jwt_secret=_setting("QUEUELESS_SUPABASE_JWT_SECRET"),
        database_url=_setting("QUEUELESS_DATABASE_URL"),
        migration_database_url=_setting("QUEUELESS_MIGRATION_DATABASE_URL"),
        database_sslrootcert=_setting("QUEUELESS_DATABASE_SSLROOTCERT"),
    )


def valid_origin(value: str, https_only: bool = False) -> bool:
    try:
        url = urlsplit(value)
        _ = url.port
        if not url.netloc or url.username or url.password or url.path or url.query or url.fragment:
            return False
        if any(character.isspace() or character in "*\\?#@" for character in value):
            return False
        return (
            url.scheme == "https"
            and bool(url.hostname)
            or (
                not https_only
                and url.scheme == "http"
                and url.hostname in {"localhost", "127.0.0.1", "::1"}
            )
        )
    except ValueError:
        return False


def load_cors_origins() -> list[str]:
    origins = list(get_settings().cors_origins)
    if not all(valid_origin(origin) for origin in origins):
        raise ValueError("QUEUELESS_CORS_ORIGINS must list exact HTTPS or local loopback origins.")
    return origins
