# Database and state transitions

This is the initial QueueLess application schema implemented on Supabase-hosted PostgreSQL. Use UUID primary keys for entities, `timestamptz` for instants, and UTC in storage and transport. Convert business date filters to UTC using the business's IANA time zone. Define foreign keys and named constraints in Alembic migrations and SQLAlchemy models.

## Connection and schema boundaries

- Use a TLS-verified PostgreSQL connection with `sslmode=verify-full`. For a long-running FastAPI service use Supabase's direct endpoint where IPv6 is reachable, or the Dashboard's session pooler on port 5432 for IPv4-only development and deployment networks. Do not use transaction pool mode for this SQLAlchemy process: the service keeps a small bounded pool and uses transaction-scoped locks. The shared transaction pooler is for short-lived serverless traffic and has prepared-statement/session-state limitations.
- Keep all application tables in the dedicated `queueless` schema. Do not add that schema to Supabase Data API exposed schemas, and revoke `PUBLIC`, `anon` and `authenticated` grants. Enable RLS on each application table. The backend-only `queueless_runtime` role receives scoped runtime permissions within this schema and does not have `BYPASSRLS`. FastAPI sets a transaction-local `queueless.owner_id` from the verified token; PostgreSQL owner policies scope rows through that value and the context ends with the transaction. The Phase 5 migration adds transaction-local policies for public queue codes, customer credential digests, and the queue context resolved by FastAPI. The public Data API has no access to these tables. Keep the runtime credential in backend secret configuration. The separate migration credential owns schema DDL. Migration 0003 removes runtime DELETE privileges. Review roles and grants in each hosted project.
- Supabase Auth manages `auth.users` and `auth.sessions`; Alembic manages only `queueless`. `owner_profiles.id` references the provider user UUID. FastAPI locally verifies the access-token signature, issuer, audience, expiry, user UUID, session UUID and role, then confirms provider acceptance and matching user before protected requests. A backend SQLAlchemy connection never trusts JWT claims supplied in a body.
- Run migrations and concurrency tests only against a dedicated hosted development/test project with test-only credentials. Supply separate runtime, migration and `QUEUELESS_TEST_DATABASE_URL` values. Do not run `alembic upgrade` until the destination project and backup/approval are confirmed.
## Entities and relationships

| Entity | Fields and relationships | Integrity |
| --- | --- | --- |
| `owner_profiles` | `id` references `auth.users.id`, `created_at` | Local owner profile keyed by the verified Supabase user UUID. Supabase owns email, password and session data. |
| `businesses` | `id`, `owner_id`, `name`, `timezone`, `created_at`, `updated_at` | Unique `owner_id`. One business per owner. |
| `queues` | `id`, `business_id`, `name`, `join_code`, `cast_code`, `intake_status`, `next_token`, `next_position`, `version`, `default_service_minutes`, `arrival_buffer_minutes`, `flexturn_enabled`, `slot_freed_at`, timestamps | Many queues per business. Unique generated join and cast codes in their respective namespaces. Counters start at 1, version at 0 and intake at `closed`. `slot_freed_at` starts null. |
| `customer_sessions` | `id`, `credential_digest`, `created_at`, `expires_at` | Unique digest of a randomly generated credential. Seven-day expiry on bootstrap, refreshed to seven days from issuance of a new ticket. |
| `tickets` | `id`, `queue_id`, `customer_session_id`, `token_number`, `service_position`, `status`, `joined_at`, `called_at`, `service_started_at`, `ended_at` | Many tickets per queue or customer session. Unique `(queue_id, token_number)` and `(queue_id, service_position)`. Customer session binding may be detached only for terminal history after credential cleanup. |
| `queue_events` | `id`, `queue_id`, nullable `ticket_id`, `event_type`, `actor_type`, nullable `actor_id`, JSONB `payload`, `created_at` | Append-only operational history with validated event and actor types. Indexed by queue and time. |
| `flexturn_requests` | `id`, `ticket_id`, `status`, `requested_at`, `resolved_at`, `resolved_by_owner_id` | Unique `ticket_id`. Owner recorded for approval or decline. Server void records have no deciding owner. |
| `idempotency_keys` | `actor_kind`, `actor_id`, `key`, `command_fingerprint`, `result_status`, `result_body`, `created_at` | Unique `(actor_kind, actor_id, key)`. Actor is the owner ID or customer session ID. `result_body` is a minimal immutable receipt with resource IDs and committed version where applicable. |

## Constraints and indexes

- Use check constraints for valid enum values, positive ticket counters and positions, nonnegative versions and valid estimate settings. Use a fixed display format such as `001` with a minimum width of three digits and room to grow. Numbers are unique within the queue for its lifetime and do not reset when intake closes.
- Add a unique partial index on `tickets(queue_id)` where status is `called` or `in_service`. This protects the one service slot across both stages. Add a unique partial index on `(queue_id, customer_session_id)` for `waiting`, `called` or `in_service`, and a check requiring an active ticket to have a customer session binding.
- Require timestamp combinations consistent with each status. `waiting` lacks call, service and end times. `called` has call time only. `in_service` has call and start times. Terminal states carry an end time. `completed` has both call and service start, `missed` has call time and no service start, and `cancelled` may have a call time and has no service start. Check chronological order for populated timestamps. A FlexTurn resolution time is present iff the request is no longer pending.
- Index waiting tickets by `(queue_id, service_position)` with a `waiting` predicate. Index queue ownership, ticket lookups by customer session, tickets by `(queue_id, joined_at)`, and completed duration sampling by `(queue_id, ended_at)` for recent completed tickets. Review query plans against representative test data.
- Use explicit cleanup of retention-dependent children. Expired customer credentials linked to active tickets may be kept as unusable rows until the owner resolves the ticket. Owner recovery uses Supabase Auth. Use a restricted owner foreign key and resolve the business and application data before deleting the provider identity. Proposed retention for approval is seven days for idempotency receipts, 90 days for terminal ticket history and FlexTurn outcomes, and 30 days for operational logs. Expiry starts at receipt creation, ticket end, or log creation respectively. Retain customer session metadata only as needed for credential expiry and active bindings. Analytics in the MVP reads retained history directly. Confirm deletion order and restore policy before launch.

## Intake transitions

| From | Command | To | Condition |
| --- | --- | --- | --- |
| `closed` | `open` | `open` | Owner action. |
| `open` | `pause` | `paused` | Owner action. |
| `paused` | `resume` | `open` | Owner action. |
| `open`, `paused` | `close` | `closed` | No active ticket. |

`open` accepts new tickets. `paused` drains existing tickets using normal operations. `closed` has no active tickets. Other transitions conflict unless the request is a replay of a committed command. Resolve any existing active browser ticket before testing intake availability on a join retry.

## Ticket transitions

| From | Action and actor | To | Conditions and effects |
| --- | --- | --- | --- |
| No active ticket | `join`, customer | `waiting` | Intake open and browser access valid. Assign immutable token and initial service position. |
| `waiting` | `call_next`, owner | `called` | Service slot free. Select lowest service position across all waiting tickets. Void a pending FlexTurn request on the selected ticket. |
| `called` | `start_service`, owner | `in_service` | Same ticket still occupies the slot. Stamp service start. |
| `in_service` | `complete`, owner | `completed` | Stamp end and free the slot. |
| `called` | `mark_missed`, owner | `missed` | Manual owner decision. Stamp end and free the slot. |
| `waiting`, `called` | `cancel`, customer | `cancelled` | Only the issuing browser session. Stamp end, void any pending request and free the slot if called. |

Completed and cancelled tickets are final. A missed ticket can be recalled by the owner into the tail when intake is open or paused and the original customer has no other active ticket in that queue. The original call remains in the audit history. No automatic call, skip, cancel or expiry changes ticket status. Freeing the slot records `slot_freed_at`. FlexTurn creation requires a waiting ticket, enabled settings, and no prior request for that ticket. A pending request changes to `approved` or `declined` by the owner while the ticket is waiting, or `voided` on call or cancellation. Approval consumes the next service position and leaves the token and ticket status unchanged. Each outcome is final.

## Write transactions and retry behaviour

1. Validate the request and identity. For a join, lock the customer session before the queue if issuing a ticket may refresh session expiry. For owner queue creation, lock the business row. For existing queue commands, lock the queue row using `SELECT ... FOR UPDATE` before reading mutable ticket or request rows or taking any of their locks. Use a consistent lock order and keep transactions short. [PostgreSQL row-level locks](https://www.postgresql.org/docs/current/explicit-locking.html#LOCKING-ROWS)
2. Claim the idempotency key in the transaction using its unique constraint. A matching committed fingerprint returns the stored receipt without running the command again. A different fingerprint conflicts. Recheck resource access and current state under the lock. Apply the transition and update counters and timestamps, then increment the queue version once for a visible queue mutation. Queue creation starts at version 0 and a join returning an existing active ticket leaves version unchanged.
3. Commit domain changes and the successful receipt together. A rollback consumes neither a counter increment nor a successful receipt. Any retry of a rolled-back transient database failure reuses the original key. The next HTTP snapshot reflects the committed version. Each mutation uses a single database transaction regardless of the polling schedule.

Read multi-query snapshots in a short consistent read transaction, using a single statement or `REPEATABLE READ`, and calculate time-based fields against one server instant. PostgreSQL integration tests must use independent connections for competing commands. See [Architecture](ARCHITECTURE.md) for consistency and recovery behaviour.
