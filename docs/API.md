# API contract

Use JSON under `/api/v1` for product routes. Path identifiers in this document are opaque UUIDs except public `join_code` and `cast_code`. Fields use `snake_case`. Instants are ISO 8601 UTC and analytics filter dates use `YYYY-MM-DD`. Return the documented fields explicitly. FastAPI's generated OpenAPI schema becomes the machine-readable contract as each route is implemented.

`GET /api/health` is the unversioned liveness endpoint. It takes no credentials or input and returns HTTP `200` with `{"status":"ok"}` and `Cache-Control: no-store` when the API process responds.

## Common behaviour

- The official Supabase JavaScript client performs browser registration, login, logout and refresh. FastAPI does not receive passwords. The client uses memory-only session storage; a full reload requires the owner to sign in again. It sends the access token as `Authorization: Bearer <access_token>` to protected QueueLess endpoints.
- FastAPI validates the JWT signature using the configured Supabase signing keys, algorithm allowlist, issuer, `authenticated` audience, expiration, subject UUID, session UUID and role. It checks that Supabase Auth accepts the token and returns the matching user. Logout does not guarantee immediate JWT invalidation. Owner IDs always come from verified claims, never request fields.
- Use exact allowlisted origins for browser requests, `Content-Type: application/json` for writes, and `Cache-Control: no-store` for private responses. CORS is restricted to configured origins. Owner endpoints use bearer authorization rather than ambient cookies. Customer ticket access also uses an explicit bearer credential.
- Endpoints marked **Key** require an `Idempotency-Key` header containing a client-generated UUID. Reuse the same key and payload when retrying an uncertain outcome. Fingerprint the normalized method, target and validated payload in the actor scope. Replays return the original success status and receipt while the receipt and access remain valid. Seven days is the proposed cleanup policy. Changing the command or payload on a reused key returns `409 idempotency_key_reused`.
- Errors must be safe, generic and free of tokens, credentials, SQL or provider internals. Use `401` for missing or invalid credentials, `403` for rejected origin, `404` for unknown or out-of-scope identifiers, `409` for conflicts, `422` for malformed input and `503` for unavailable dependencies.

## Identity and business

| Method and path | Input and access | Success |
| --- | --- | --- |
| Supabase Auth SDK `signUp` | Public frontend. Email and password go directly to Supabase Auth over TLS. Configure the exact `/login` email callback in the Supabase dashboard. | Provider session in memory, or a confirmation-required message when email confirmation is enabled. |
| Supabase Auth SDK `signInWithPassword` | Public frontend. Password is sent directly to Supabase Auth and cleared from the form after the request. | Provider session in memory. |
| Supabase Auth SDK `signOut` | Current in-memory session. | Provider revocation and local memory cleared. |
| `GET /api/v1/auth/session` | Verified Supabase bearer access token. Creates the local owner profile if needed. | `200` `{ owner: { id, email }, business: null | { id, name, timezone } }`. |
| `POST /api/v1/business` | Owner bearer token and no existing business. `{ name, timezone }`. | `201` `{ id, name, timezone }`. A second business returns `409 business_exists`. |
| `GET /api/v1/business` | Owner bearer token. | `200` `{ id, name, timezone }`, or `404` before onboarding. |
| `PATCH /api/v1/business` | Owner bearer token. One or both of `{ name, timezone }`. | `200` updated business. |
| `POST /api/v1/queues` | Owner bearer token, existing business and `Idempotency-Key: <UUID>`. `{ name, default_service_minutes?, arrival_buffer_minutes?, flexturn_enabled? }`. | `201` queue record and generated join/cast codes. Queue starts closed. Matching retries replay the original receipt; key reuse with a different payload returns `409`. |
| `GET /api/v1/queues` | Owner bearer token. | `200` queues scoped to the verified owner's business. |

The application stores the owner profile and business data separately from provider credentials. Supabase Auth owns email verification, password policy, password storage, recovery and sessions. `owner.id` is the verified Supabase user UUID; the backend ignores frontend-supplied identity and ownership fields. Queue creation checks that the verified owner has a business before inserting the queue and creation event in one database transaction. Phase 5 adds transactional customer and owner queue operations below.
## Owner queue management

Owner paths below resolve queues through the current owner's business. A session without an onboarded business must complete setup before using owner queue endpoints.

| Method and path | Input | Success |
| --- | --- | --- |
| `GET /queues` | Pagination. | `200` queue summaries for the owner dashboard and list. |
| `POST /queues` | **Key.** `{ name, default_service_minutes?, arrival_buffer_minutes?, flexturn_enabled? }`. | `201` queue receipt. Get details to obtain share links. |
| `GET /queues/{queue_id}` | Optional waiting-list offset. | `200` owner queue snapshot. |
| `PATCH /queues/{queue_id}` | **Key.** One or more creation fields. | `200` receipt. |
| `POST /queues/{queue_id}/intake` | **Key.** `{ action: open \| pause \| resume \| close }`. | `200` receipt. |
| `POST /queues/{queue_id}/call-next` | **Key.** `{}`. | `200` receipt identifying called ticket. |
| `POST /queues/{queue_id}/tickets/{ticket_id}/transition` | **Key.** `{ action: start_service \| complete \| mark_missed \| recall \| cancel }`. | `200` receipt for the named ticket. |
| `POST /queues/{queue_id}/flexturn/{request_id}/decision` | **Key.** `{ decision: approve \| decline }`. | `200` receipt for ticket and request. |
| `GET /analytics` | Optional `queue_id` and required `from` and `to` in the business time zone. Both dates inclusive, at most 90 calendar days. | `200` analytics for owned queues. |

Queue creation defaults to five minutes of service, a five-minute early buffer and FlexTurn disabled. Proposed validation bounds are trimmed queue and business names of 1–80 characters, service duration of 1–120 integer minutes and arrival buffer of 0–60 integer minutes. Require a valid IANA time zone. Queue-specific conflicts include `slot_occupied`, `no_waiting_ticket`, `queue_has_active_tickets`, `invalid_transition` and `request_already_resolved`. Return state conflict if the command no longer applies to the expected ticket.

Queue summary is `{ queue_id, name, intake_status, waiting_count, active_count, queue_version }`. Active count includes waiting, called and in-service tickets. Owner snapshot adds `{ server_time, settings, links, active_ticket, waiting_tickets: { items, next_cursor } }`. `settings` carries the three creation settings. `links` contains same-origin `join_path` and `cast_path`. `active_ticket` is a nullable ticket summary. Waiting item and active ticket summaries are `{ ticket_id, token, status, joined_at, called_at, service_started_at, flexturn }`. Owners can see and decide pending requests inline on waiting rows. `flexturn` is null or `{ request_id, status, requested_at, resolved_at }`. Analytics is `{ from, to, timezone, queue_id, issued_count, status_counts, average_wait_to_call_seconds, called_sample_count, customers_served, average_service_seconds, completion_rate }` with nullable queue filter and average. Select by `joined_at` from local midnight of `from` up to the next local midnight after `to`.

Owner snapshots and event history use an optional numeric offset. Read recent audit events at `GET /api/v1/queues/{queue_id}/events`. Recall returns a missed ticket to the tail with its original token. The owner can also cancel a waiting or called ticket. Completion rate divides completed tickets by all tickets issued in the selected period.

## Joining, tickets and QueueCast

Bootstrap with `POST /api/v1/public/customer-session`. The response contains an opaque `credential` and `expires_at`. Send it as `Authorization: Bearer <credential>` for customer routes. The browser keeps it in tab session storage so a reload can restore access. Use the same credential and idempotency key when retrying a join. QueueCast returns up to five upcoming display tokens and no ticket IDs or customer details.

| Method and path | Input and access | Success |
| --- | --- | --- |
| `GET /public/queues/{join_code}` | Public. | `200` `{ business_name, queue_name, intake_status }`. |
| `GET /public/queues/{join_code}/my-ticket` | Customer session. | `200` `{ ticket_id }`, null when there is no active ticket for this browser and queue. |
| `POST /public/queues/{join_code}/join` | **Key.** Customer session. `{}`. | `201` receipt for a new ticket or `200` receipt for an existing active ticket for the same session. Replays preserve the original status. |
| `GET /tickets/{ticket_id}` | Customer session bound to ticket. | `200` private ticket snapshot. |
| `POST /tickets/{ticket_id}/cancel` | **Key.** Same binding. `{}`. | `200` ticket receipt. |
| `POST /tickets/{ticket_id}/flexturn` | **Key.** Same binding. `{}`. | `201` ticket and FlexTurn receipt. |
| `GET /public/cast/{cast_code}` | Public. | `200` `{ queue_name, intake_status, current_token, upcoming_tokens, stage, queue_version, server_time }`. |

New joins into paused and closed queues return `409 queue_paused` and `409 queue_closed`. A valid browser session can retrieve its active ticket even when intake is paused. FlexTurn conflicts include `flexturn_disabled`, `flexturn_already_requested` and `invalid_transition`. All timestamps can be rendered in the business time zone.

Ticket snapshots contain `{ ticket_id, token, status, joined_at, called_at, service_started_at, ended_at, queue_name, join_path, intake_status, timezone, people_ahead, queue_version, server_time, flexturn_enabled, flexturn, pulse, smart_arrival }`. `token` is a display string. Transition timestamps are null before their events and `people_ahead` is null outside `waiting`. FlexTurn uses the owner snapshot shape. `pulse` is `moving_quickly`, `moving_steadily`, `delayed` or `insufficient_data`. `smart_arrival` is `{ mode, window_start, window_end, estimated_wait_seconds }` where mode is `window`, `head_over_now` or `unavailable`. Bounds are null outside `window`. The client overlays connection and stale states locally. Do not expose other customers' ticket identifiers or token histories. QueueCast exposes a nullable current token and a `stage` of `idle`, `called` or `in_service`.

## Polling snapshots

Poll the authorised `GET /queues/{queue_id}`, `GET /tickets/{ticket_id}` or `GET /public/cast/{cast_code}` endpoint for the current visible view. Each response is `Cache-Control: no-store` and includes `queue_version` and `server_time`. Values computed from elapsed time can change between snapshots with the same queue version. Follow the interval, visibility, backoff and staleness rules in [Architecture](ARCHITECTURE.md). A `401` triggers at most one eligible owner-session refresh attempt before reauthentication. Stop polling on confirmed access loss such as `403` or `404`. Back off on `429`, `503` and transient network failures.



## Phase 6 integration

Queue management snapshots include up to ten recent missed tickets for recall. The owner view paginates waiting tickets and reloads after actions. Customer and QueueCast show a stale snapshot warning during interruptions. Snapshot responses remain compact and use no-store.

Only the public join path is encoded in the owner QR. QueueCast requests carry no customer or owner credential and return public display fields only.
