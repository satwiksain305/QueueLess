from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Column,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    SmallInteger,
    String,
    Table,
    UniqueConstraint,
    Uuid,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base

SCHEMA = "queueless"

# Minimal external reference so SQLAlchemy can resolve the Supabase Auth FK.
# Alembic migrations explicitly create only the private application schema.
Table("users", Base.metadata, Column("id", Uuid(as_uuid=True), primary_key=True), schema="auth")


class OwnerProfile(Base):
    __tablename__ = "owner_profiles"
    __table_args__ = {"schema": SCHEMA}

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("auth.users.id", ondelete="CASCADE"), primary_key=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


class Business(Base):
    __tablename__ = "businesses"
    __table_args__ = (
        UniqueConstraint("owner_id", name="uq_businesses_owner_id"),
        CheckConstraint("length(name) BETWEEN 1 AND 80", name="ck_businesses_name_length"),
        CheckConstraint("length(timezone) BETWEEN 1 AND 100", name="ck_businesses_timezone_length"),
        {"schema": SCHEMA},
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    owner_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey(f"{SCHEMA}.owner_profiles.id", ondelete="RESTRICT"),
        nullable=False,
    )
    name: Mapped[str] = mapped_column(String(80), nullable=False)
    timezone: Mapped[str] = mapped_column(String(100), nullable=False, default="Asia/Kolkata")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )


class Queue(Base):
    __tablename__ = "queues"
    __table_args__ = (
        UniqueConstraint("join_code", name="uq_queues_join_code"),
        UniqueConstraint("cast_code", name="uq_queues_cast_code"),
        CheckConstraint("length(name) BETWEEN 1 AND 80", name="ck_queues_name_length"),
        CheckConstraint(
            "intake_status IN ('open', 'paused', 'closed')", name="ck_queues_intake_status"
        ),
        CheckConstraint("next_token >= 1", name="ck_queues_next_token_positive"),
        CheckConstraint("next_position >= 1", name="ck_queues_next_position_positive"),
        CheckConstraint("version >= 0", name="ck_queues_version_nonnegative"),
        CheckConstraint(
            "default_service_minutes BETWEEN 1 AND 120", name="ck_queues_service_minutes"
        ),
        CheckConstraint("arrival_buffer_minutes BETWEEN 0 AND 60", name="ck_queues_arrival_buffer"),
        Index("ix_queues_business_created", "business_id", "created_at", "id"),
        {"schema": SCHEMA},
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    business_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey(f"{SCHEMA}.businesses.id", ondelete="CASCADE"),
        nullable=False,
    )
    name: Mapped[str] = mapped_column(String(80), nullable=False)
    join_code: Mapped[str] = mapped_column(String(32), nullable=False)
    cast_code: Mapped[str] = mapped_column(String(32), nullable=False)
    intake_status: Mapped[str] = mapped_column(String(10), nullable=False, default="closed")
    next_token: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    next_position: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    version: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    default_service_minutes: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=5)
    arrival_buffer_minutes: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=5)
    flexturn_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    slot_freed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )


class CustomerSession(Base):
    __tablename__ = "customer_sessions"
    __table_args__ = (
        UniqueConstraint("credential_digest", name="uq_customer_sessions_credential_digest"),
        CheckConstraint(
            "length(credential_digest) = 64", name="ck_customer_sessions_digest_length"
        ),
        CheckConstraint("expires_at > created_at", name="ck_customer_sessions_expiry_after_create"),
        Index("ix_customer_sessions_expires_at", "expires_at"),
        {"schema": SCHEMA},
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    credential_digest: Mapped[str] = mapped_column(String(64), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)


class Ticket(Base):
    __tablename__ = "tickets"
    __table_args__ = (
        UniqueConstraint("queue_id", "token_number", name="uq_tickets_queue_token"),
        UniqueConstraint("queue_id", "service_position", name="uq_tickets_queue_position"),
        CheckConstraint(
            "status IN ('waiting', 'called', 'in_service', 'completed', 'cancelled', 'missed')",
            name="ck_tickets_status",
        ),
        CheckConstraint("token_number >= 1", name="ck_tickets_token_positive"),
        CheckConstraint("service_position >= 1", name="ck_tickets_position_positive"),
        CheckConstraint(
            "(status NOT IN ('waiting', 'called', 'in_service') OR customer_session_id IS NOT NULL)",
            name="ck_tickets_active_has_customer_session",
        ),
        CheckConstraint(
            "(status = 'waiting' AND called_at IS NULL AND service_started_at IS NULL AND ended_at IS NULL) OR "
            "(status = 'called' AND called_at IS NOT NULL AND service_started_at IS NULL AND ended_at IS NULL) OR "
            "(status = 'in_service' AND called_at IS NOT NULL AND service_started_at IS NOT NULL AND ended_at IS NULL) OR "
            "(status = 'completed' AND called_at IS NOT NULL AND service_started_at IS NOT NULL AND ended_at IS NOT NULL) OR "
            "(status = 'missed' AND called_at IS NOT NULL AND service_started_at IS NULL AND ended_at IS NOT NULL) OR "
            "(status = 'cancelled' AND service_started_at IS NULL AND ended_at IS NOT NULL)",
            name="ck_tickets_status_timestamps",
        ),
        CheckConstraint(
            "(called_at IS NULL OR called_at >= joined_at) AND "
            "(service_started_at IS NULL OR service_started_at >= called_at) AND "
            "(ended_at IS NULL OR ended_at >= COALESCE(service_started_at, called_at, joined_at))",
            name="ck_tickets_timestamp_order",
        ),
        Index(
            "uq_tickets_one_service_slot",
            "queue_id",
            unique=True,
            postgresql_where=text("status IN ('called', 'in_service')"),
        ),
        Index(
            "uq_tickets_active_customer_session",
            "queue_id",
            "customer_session_id",
            unique=True,
            postgresql_where=text("status IN ('waiting', 'called', 'in_service')"),
        ),
        Index(
            "ix_tickets_waiting_order",
            "queue_id",
            "service_position",
            postgresql_where=text("status = 'waiting'"),
        ),
        Index("ix_tickets_customer_session", "customer_session_id"),
        Index("ix_tickets_queue_joined", "queue_id", "joined_at"),
        Index("ix_tickets_queue_ended", "queue_id", "ended_at"),
        {"schema": SCHEMA},
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    queue_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey(f"{SCHEMA}.queues.id", ondelete="CASCADE"), nullable=False
    )
    customer_session_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey(f"{SCHEMA}.customer_sessions.id", ondelete="RESTRICT")
    )
    token_number: Mapped[int] = mapped_column(Integer, nullable=False)
    service_position: Mapped[int] = mapped_column(Integer, nullable=False)
    status: Mapped[str] = mapped_column(String(12), nullable=False, default="waiting")
    joined_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    called_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    service_started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    ended_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class QueueEvent(Base):
    __tablename__ = "queue_events"
    __table_args__ = (
        CheckConstraint(
            "event_type IN ('queue_created', 'queue_configured', 'ticket_recalled', 'intake_changed', 'ticket_joined', 'ticket_called', "
            "'service_started', 'ticket_completed', 'ticket_cancelled', 'ticket_missed', 'flexturn_requested', 'flexturn_resolved')",
            name="ck_queue_events_event_type",
        ),
        CheckConstraint(
            "actor_type IN ('owner', 'customer', 'system')", name="ck_queue_events_actor_type"
        ),
        Index("ix_queue_events_queue_created", "queue_id", "created_at", "id"),
        {"schema": SCHEMA},
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    queue_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey(f"{SCHEMA}.queues.id", ondelete="CASCADE"), nullable=False
    )
    ticket_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey(f"{SCHEMA}.tickets.id", ondelete="SET NULL")
    )
    event_type: Mapped[str] = mapped_column(String(32), nullable=False)
    actor_type: Mapped[str] = mapped_column(String(10), nullable=False)
    actor_id: Mapped[uuid.UUID | None] = mapped_column(Uuid(as_uuid=True))
    payload: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False, default=dict)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


class FlexTurnRequest(Base):
    __tablename__ = "flexturn_requests"
    __table_args__ = (
        UniqueConstraint("ticket_id", name="uq_flexturn_requests_ticket"),
        CheckConstraint(
            "status IN ('pending', 'approved', 'declined', 'voided')",
            name="ck_flexturn_requests_status",
        ),
        CheckConstraint(
            "(status = 'pending' AND resolved_at IS NULL) OR (status <> 'pending' AND resolved_at IS NOT NULL)",
            name="ck_flexturn_requests_resolution_time",
        ),
        Index("ix_flexturn_requests_status_requested", "status", "requested_at"),
        {"schema": SCHEMA},
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    ticket_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey(f"{SCHEMA}.tickets.id", ondelete="CASCADE"), nullable=False
    )
    status: Mapped[str] = mapped_column(String(10), nullable=False, default="pending")
    requested_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    resolved_by_owner_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey(f"{SCHEMA}.owner_profiles.id", ondelete="RESTRICT")
    )


class IdempotencyKey(Base):
    __tablename__ = "idempotency_keys"
    __table_args__ = (
        UniqueConstraint("actor_kind", "actor_id", "key", name="uq_idempotency_actor_key"),
        CheckConstraint("actor_kind IN ('owner', 'customer')", name="ck_idempotency_actor_kind"),
        CheckConstraint("result_status BETWEEN 100 AND 599", name="ck_idempotency_result_status"),
        CheckConstraint(
            "length(command_fingerprint) = 64", name="ck_idempotency_fingerprint_length"
        ),
        Index("ix_idempotency_created_at", "created_at"),
        {"schema": SCHEMA},
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    actor_kind: Mapped[str] = mapped_column(String(10), nullable=False)
    actor_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), nullable=False)
    key: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), nullable=False)
    command_fingerprint: Mapped[str] = mapped_column(String(64), nullable=False)
    result_status: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    result_body: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
