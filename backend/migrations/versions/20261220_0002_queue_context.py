"""Scope public queue transactions to an intake, cast or verified customer ticket."""

from alembic import op

revision = "20261220_0002"
down_revision = "20261220_0001"
branch_labels = None
depends_on = None

QUEUE = "NULLIF(current_setting('queueless.queue_id', true), '')::uuid"
CUSTOMER = "NULLIF(current_setting('queueless.customer_id', true), '')::uuid"
DIGEST = "current_setting('queueless.customer_digest', true)"
POLICIES = {
    "queues": (
        f"id = {QUEUE} OR join_code = current_setting('queueless.join_code', true) "
        "OR cast_code = current_setting('queueless.cast_code', true)"
    ),
    "businesses": "id = NULLIF(current_setting('queueless.public_business_id', true), '')::uuid",
    "customer_sessions": f"credential_digest = {DIGEST}",
    "tickets": f"queue_id = {QUEUE} OR customer_session_id = {CUSTOMER}",
    "flexturn_requests": f"EXISTS (SELECT 1 FROM queueless.tickets t WHERE t.id = ticket_id AND t.queue_id = {QUEUE})",
    "queue_events": f"queue_id = {QUEUE}",
    "idempotency_keys": f"actor_kind = 'customer' AND actor_id = {CUSTOMER}",
}


EVENTS = (
    "'queue_created', 'intake_changed', 'ticket_joined', 'ticket_called', "
    "'service_started', 'ticket_completed', 'ticket_cancelled', 'ticket_missed', "
    "'flexturn_requested', 'flexturn_resolved'"
)


def event_constraint(values, validation=""):
    op.execute("ALTER TABLE queueless.queue_events DROP CONSTRAINT ck_queue_events_event_type")
    op.execute(
        "ALTER TABLE queueless.queue_events ADD CONSTRAINT ck_queue_events_event_type "
        f"CHECK (event_type IN ({values})) {validation}"
    )


def upgrade():
    event_constraint(EVENTS + ", 'queue_configured', 'ticket_recalled'")
    for table, condition in POLICIES.items():
        op.execute(
            f"CREATE POLICY public_context ON queueless.{table} USING ({condition}) WITH CHECK ({condition})"
        )
    op.execute("""
        DO $$ BEGIN
          IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'queueless_runtime') THEN
            REVOKE ALL ON TABLE queueless.alembic_version FROM queueless_runtime;
          END IF;
        END $$
    """)


def downgrade():
    event_constraint(EVENTS, "NOT VALID")
    for table in POLICIES:
        op.execute(f"DROP POLICY public_context ON queueless.{table}")
