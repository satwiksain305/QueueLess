from logging.config import fileConfig
from pathlib import Path

from alembic import context
from sqlalchemy import engine_from_config, pool

from app.config import get_settings
from app.db import models  # noqa: F401 - registers model metadata
from app.db.base import Base

config = context.config
if config.config_file_name is not None:
    fileConfig(config.config_file_name)

target_metadata = Base.metadata


def migration_url() -> str:
    url = get_settings().migration_database_url
    if not url:
        raise RuntimeError(
            "Set QUEUELESS_MIGRATION_DATABASE_URL to the authorised hosted project's migration connection."
        )
    if url.startswith("postgresql://"):
        url = url.replace("postgresql://", "postgresql+psycopg://", 1)
    if not url.startswith("postgresql+psycopg://"):
        raise RuntimeError("Migration URL must use PostgreSQL with Psycopg 3.")
    return url


def ssl_connection_args() -> dict[str, object]:
    settings = get_settings()
    if not settings.database_sslrootcert:
        raise RuntimeError(
            "Set QUEUELESS_DATABASE_SSLROOTCERT to the Supabase CA certificate path."
        )
    certificate = Path(settings.database_sslrootcert)
    if not certificate.is_absolute():
        certificate = Path(__file__).resolve().parents[1] / certificate
    if not certificate.is_file():
        raise RuntimeError("The configured Supabase CA certificate file is unavailable.")
    return {"sslmode": "verify-full", "sslrootcert": str(certificate), "connect_timeout": 5}


def run_migrations_offline() -> None:
    context.configure(
        url=migration_url(),
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
        include_schemas=True,
        version_table_schema="queueless",
    )
    context.execute("CREATE SCHEMA IF NOT EXISTS queueless")
    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    config.set_main_option("sqlalchemy.url", migration_url().replace("%", "%%"))
    connectable = engine_from_config(
        config.get_section(config.config_ini_section, {}),
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
        connect_args=ssl_connection_args(),
    )
    with connectable.connect() as connection:
        connection.exec_driver_sql("CREATE SCHEMA IF NOT EXISTS queueless")
        connection.commit()
        context.configure(
            connection=connection,
            target_metadata=target_metadata,
            include_schemas=True,
            version_table_schema="queueless",
        )
        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
