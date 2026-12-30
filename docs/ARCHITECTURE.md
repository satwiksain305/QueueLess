# Architecture

## Request flow

```mermaid
flowchart TD
  Web["Vercel · React and TypeScript"] --> Demo["Public demo · local memory only"]
  Web --> Owner["Business workspace"]
  Web --> Guest["Guest ticket"]
  Web --> Cast["QueueCast"]
  Owner <-->|Sign in and receive access token| Auth["Supabase Auth"]
  Owner -->|Bearer token| API["Render · FastAPI"]
  Guest -->|Public join and guest credentials| API
  Cast -->|Poll public display code| API
  API -->|Verify owner identity| Auth
  API --> Engine["Queue engine · SQLAlchemy transactions"]
  Engine -->|Restricted runtime role| DB[("Supabase PostgreSQL · private schema with RLS")]
  Migrations["Alembic · migration role"] -->|Schema changes only| DB
```

Arrows show request paths. FastAPI returns public display fields to QueueCast and checks a guest credential before returning private ticket details. Owner signing keys can be cached. The browser never connects directly to the application tables.

## Runtime and boundaries

Run Vite and FastAPI locally. QueueLess needs no local database or infrastructure. Use a hosted Supabase development project for PostgreSQL and Auth, and a separate hosted project for integration tests. Keep production data and identities separate. The deployment target is Vercel for the frontend and one Render FastAPI web service or equivalent. Start with one Uvicorn process and a small database pool.

| Area | Responsibility |
| --- | --- |
| Frontend | React and TypeScript, React Router, Tailwind CSS and Lucide React as screens need icons. Hooks manage screen data and polling. Context holds shared state such as theme and owner session. Use CSS transitions, transforms and lightweight SVG for motion. |
| HTTP and identity | The official Supabase JavaScript client performs business registration, login, logout and session refresh. It keeps access and refresh tokens in memory only. FastAPI verifies bearer access tokens and derives the owner ID from verified claims before applying access checks and returning role-specific projections. |
| Queue domain | One modular backend contains business and queue rules, token allocation, FIFO order, transitions, FlexTurn, estimates and analytics. Commands enforce invariants in database transactions. |
| Persistence | SQLAlchemy uses Supabase-hosted PostgreSQL as the authoritative queue store. Alembic owns versioned migrations for the application schema. |

Development uses no Docker or Docker Desktop, local PostgreSQL, Redis, microservices or background workers. Add dependencies only for implemented features. SQLAlchemy and Alembic manage the application schema; Psycopg 3 connects to hosted PostgreSQL; PyJWT verifies access tokens; the official Supabase JavaScript client manages browser Auth sessions. FastAPI uses HTTPX to confirm that an otherwise valid JWT still belongs to a live provider user session.

## Polling and queue consistency

1. Fetch the current screen's role-specific HTTP snapshot on entry. Read queue version, state, relevant tickets and estimates from a consistent database view. Set a request timeout, keep only one request in flight per polling scope and schedule the next request after the current one settles. Cancel work on navigation. Ignore responses for a previous scope or those older by `queue_version`, then `server_time` for equal versions.
2. Start with five-second intervals on visible live management, live ticket and QueueCast pages. Ease to 15 seconds for a visible idle display or idle management page with no active tickets. Stop polling terminal tickets and hidden tabs. Refetch immediately when a view becomes visible, the network comes back, or the owner completes a mutation in that scope. Keep polling local to live views and bound list sizes. Delay and arrival estimates can change without a version increment.
3. On failure, show that the page is retrying, retain the last successful snapshot and use capped exponential backoff with jitter. Honour `Retry-After`. Mark it stale after two consecutive failures or when the last successful read is older than 45 seconds during a connection interruption. While stale, suppress arrival guidance and disable controls that depend on current queue state until refresh succeeds. Handle access errors separately and stop if the resource is inaccessible. After a reload or outage, show the latest state without replaying transitions the page never observed.

Measure visible-tab turn-update latency, requests per active session, and database load during the pilot. Consider WebSockets only if tuning polling cannot meet measured product needs and the deployment and operating cost is justified. The MVP contract uses HTTP snapshots and versioned writes. [API](API.md) · [Database](DATABASE.md)

## Security and privacy

- **Business authentication.** The browser uses the official Supabase JavaScript client for sign-up, login, logout and automatic refresh. Set `persistSession: false` and `autoRefreshToken: true`; tokens exist in memory only and the user signs in again after a full reload. The frontend receives only the project URL and publishable key. FastAPI requires `Authorization: Bearer <access_token>`, validates the signature using the configured project's JWKS for asymmetric keys, and supports legacy HS256 only when the backend-only JWT secret is explicitly configured. Verify an algorithm allowlist, issuer, `authenticated` audience, expiry, subject UUID, session UUID and `authenticated` role. Check provider acceptance and the matching user before protected operations. Logout does not guarantee immediate JWT invalidation. Never accept a frontend-supplied user ID or owner claim. [Supabase JWT verification](https://supabase.com/docs/guides/auth/jwts) · [Supabase session lifecycle](https://supabase.com/docs/guides/auth/sessions)
- **Authorisation.** Map the verified Supabase user ID to the QueueLess owner record. Every owner query and mutation is scoped through that owner's business. A customer can access only a ticket issued to their anonymous browser session. Return the same not-found response for missing and out-of-scope records. Use explicit public projections for QR intake and QueueCast. Keep application tables in a private schema and use a restricted runtime role with separate migration credentials. Disable the unused Supabase Data API. [Supabase data API security](https://supabase.com/docs/guides/api/securing-your-api)
- **Anonymous customer access.** Guests use explicit bearer credentials stored in tab session storage. PostgreSQL stores only their digests. Ticket links contain identifiers only.
- **Browser protection.** Use exact CORS origins, HTTPS, no-store live responses and a CSP. Owner and customer requests omit ambient cookies. Confirm exact Auth callback URLs. See SECURITY.md for residual XSS and token lifetime risks.
- **Abuse and data lifecycle.** Use Supabase Auth limits and configure request limits on public routes, polling and mutations before pilot use. Bound inputs and pagination. Restrict access to hosted secrets and redact passwords, cookies, tokens and customer identifiers from logs. Approve retention, backup and restore, deletion and incident procedures before launch. Run cleanup as an authorised maintenance operation on the approved schedule.

## Deployment

- **Vercel.** Deploy from frontend and publish dist. The production client calls the HTTPS Render origin directly and Vite proxies locally. The frontend config supplies SPA fallback and security headers.
- **Render or equivalent.** Build from `backend/` with `pip install -r requirements.txt` and start `uvicorn app.main:app --host 0.0.0.0 --port $PORT`. Use `/api/health` for process liveness. Add a bounded database readiness check when persistence is implemented and validate migrations before release. Store database and Auth configuration on the backend host. Run migrations once per approved release using the migration credentials. [Render FastAPI deployment](https://render.com/docs/deploy-fastapi)
- **Supabase.** Use a TLS-verified PostgreSQL connection. Use the dashboard's session pooler when the developer or deployment network is IPv4-only, or a direct connection where reachable. Budget just a few SQLAlchemy connections per service instance. [Supabase database connections](https://supabase.com/docs/guides/database/connecting-to-postgres)

## Verification strategy

| Layer | Required coverage |
| --- | --- |
| Pytest unit and API | State transitions, FIFO, FlexTurn, Smart Arrival, role-specific access, CSRF and error handling. Mock Auth and database boundaries when the test needs no provider behaviour. |
| Pytest with hosted Supabase | Migrations, uniqueness, rollback, parallel joins and calls via independent connections, role grants, cross-owner and cross-ticket isolation, and provider token revocation. Run explicitly with test-only credentials. |
| Vitest | Form feedback, simulation reset, theme, polling intervals and pause/resume, version handling, backoff and stale arrival guidance. |
| Playwright | One worker locally. Cover the owner and customer journey, FlexTurn, QueueCast, polling recovery, and keyboard and theme behaviour. Phase 1's health checks need only the two local servers. |
| Manual pilot gate | Real-device and slow-network checks, screen reader, production proxy and cookie tests, database restore, and support readiness. |
