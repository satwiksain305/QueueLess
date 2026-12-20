"""Remove database delete permissions from the API runtime role."""

from alembic import op

revision = "20261220_0003"
down_revision = "20261220_0002"
branch_labels = None
depends_on = None

TABLES = (
    "owner_profiles",
    "businesses",
    "queues",
    "customer_sessions",
    "tickets",
    "flexturn_requests",
    "idempotency_keys",
)


def change_grants(grant: bool):
    tables = ", ".join(f"queueless.{name}" for name in TABLES)
    command = f"GRANT DELETE ON {tables} TO" if grant else f"REVOKE DELETE ON {tables} FROM"
    op.execute(f"""
        DO $$ BEGIN
            IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'queueless_runtime') THEN
                EXECUTE '{command} queueless_runtime';
            END IF;
        END $$
    """)


def upgrade():
    change_grants(False)


def downgrade():
    change_grants(True)
