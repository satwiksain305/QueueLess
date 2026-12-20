"""Create the initial QueueLess private schema and enable RLS.

Revision ID: 20261220_0001
Revises:
"""

from alembic import op
from sqlalchemy import text

from app.db import models  # noqa: F401 - registers model metadata
from app.db.base import Base

revision = "20261220_0001"
down_revision = None
branch_labels = None
depends_on = None

SCHEMA = "queueless"


def upgrade() -> None:
    connection = op.get_bind()
    op.execute(text(f"CREATE SCHEMA IF NOT EXISTS {SCHEMA}"))
    app_tables = [table for table in Base.metadata.sorted_tables if table.schema == SCHEMA]
    Base.metadata.create_all(bind=connection, tables=app_tables, checkfirst=True)

    for table in app_tables:
        op.execute(text(f'ALTER TABLE "{SCHEMA}"."{table.name}" ENABLE ROW LEVEL SECURITY'))
        op.execute(text(f'REVOKE ALL ON TABLE "{SCHEMA}"."{table.name}" FROM PUBLIC'))
        op.execute(text(f'REVOKE ALL ON TABLE "{SCHEMA}"."{table.name}" FROM anon, authenticated'))

    op.execute(text(f"REVOKE ALL ON SCHEMA {SCHEMA} FROM PUBLIC, anon, authenticated"))
    owner_context = "NULLIF(current_setting('queueless.owner_id', true), '')::uuid"
    policies = {
        "owner_profiles": f"id = {owner_context}",
        "businesses": f"owner_id = {owner_context}",
        "queues": (
            f"EXISTS (SELECT 1 FROM queueless.businesses b WHERE b.id = business_id AND b.owner_id = {owner_context})"
        ),
        "tickets": (
            f"EXISTS (SELECT 1 FROM queueless.queues q JOIN queueless.businesses b ON b.id = q.business_id "
            f"WHERE q.id = queue_id AND b.owner_id = {owner_context})"
        ),
        "queue_events": (
            f"EXISTS (SELECT 1 FROM queueless.queues q JOIN queueless.businesses b ON b.id = q.business_id "
            f"WHERE q.id = queue_id AND b.owner_id = {owner_context})"
        ),
        "flexturn_requests": (
            f"EXISTS (SELECT 1 FROM queueless.tickets t JOIN queueless.queues q ON q.id = t.queue_id "
            f"JOIN queueless.businesses b ON b.id = q.business_id "
            f"WHERE t.id = ticket_id AND b.owner_id = {owner_context})"
        ),
        "idempotency_keys": f"actor_kind = 'owner' AND actor_id = {owner_context}",
    }
    for table_name, expression in policies.items():
        op.execute(
            text(
                f'CREATE POLICY owner_scope ON "{SCHEMA}"."{table_name}" '
                f"USING ({expression}) WITH CHECK ({expression})"
            )
        )

    op.execute(
        text(
            f"""DO $$ BEGIN
              IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'queueless_runtime') THEN
                EXECUTE 'GRANT USAGE ON SCHEMA {SCHEMA} TO queueless_runtime';
                EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA {SCHEMA} TO queueless_runtime';
                EXECUTE 'REVOKE UPDATE, DELETE ON TABLE {SCHEMA}.queue_events FROM queueless_runtime';
              END IF;
            END $$"""
        )
    )


def downgrade() -> None:
    # This is intentionally explicit. Never run downgrade against a hosted project
    # without an approved backup and release procedure.
    Base.metadata.drop_all(
        bind=op.get_bind(),
        tables=[table for table in reversed(Base.metadata.sorted_tables) if table.schema == SCHEMA],
        checkfirst=True,
    )
