from collections.abc import Generator
from functools import lru_cache
from pathlib import Path

from fastapi import Depends, HTTPException
from sqlalchemy import Engine, create_engine, text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session, sessionmaker

from app.config import get_settings
from app.security.auth import VerifiedOwner, get_current_owner


@lru_cache(maxsize=1)
def get_engine() -> Engine:
    settings = get_settings()
    url = settings.database_url
    if not url:
        raise RuntimeError(
            "Database is not configured. Set QUEUELESS_DATABASE_URL in backend/.env."
        )
    if url.startswith("postgresql://"):
        url = url.replace("postgresql://", "postgresql+psycopg://", 1)
    if not url.startswith("postgresql+psycopg://"):
        raise RuntimeError("QUEUELESS_DATABASE_URL must use PostgreSQL with Psycopg 3.")
    certificate = Path(settings.database_sslrootcert)
    if not settings.database_sslrootcert:
        raise RuntimeError(
            "Set QUEUELESS_DATABASE_SSLROOTCERT to the Supabase CA certificate path."
        )
    if not certificate.is_absolute():
        certificate = Path(__file__).resolve().parents[2] / certificate
    if not certificate.is_file():
        raise RuntimeError("The configured Supabase CA certificate file is unavailable.")
    return create_engine(
        url,
        connect_args={
            "sslmode": "verify-full",
            "sslrootcert": str(certificate),
            "connect_timeout": 5,
        },
        pool_pre_ping=True,
        pool_size=2,
        max_overflow=0,
        pool_timeout=10,
        pool_recycle=1800,
    )


@lru_cache(maxsize=1)
def get_session_factory() -> sessionmaker[Session]:
    return sessionmaker(bind=get_engine(), autoflush=False, expire_on_commit=False)


def get_db() -> Generator[Session, None, None]:
    session: Session | None = None
    try:
        session = get_session_factory()()
        session.connection()
    except (RuntimeError, OSError, SQLAlchemyError) as exc:
        if session is not None:
            session.close()
        raise HTTPException(
            status_code=503, detail="Database is not configured or unavailable."
        ) from exc
    try:
        yield session
    finally:
        session.close()


def get_owner_db(
    owner: VerifiedOwner = Depends(get_current_owner),
    db: Session = Depends(get_db, scope="function"),
) -> Generator[Session, None, None]:
    """Set the verified owner transaction-locally for the private-schema RLS policies."""
    try:
        db.execute(
            text("SELECT set_config('queueless.owner_id', :owner_id, true)"),
            {"owner_id": str(owner.id)},
        )
    except SQLAlchemyError as exc:
        db.rollback()
        raise HTTPException(
            status_code=503, detail="Database authorization context is unavailable."
        ) from exc
    try:
        yield db
    except Exception:
        db.rollback()
        raise
    else:
        try:
            db.commit()
        except SQLAlchemyError as exc:
            db.rollback()
            raise HTTPException(
                status_code=503, detail="Database request could not be committed."
            ) from exc
