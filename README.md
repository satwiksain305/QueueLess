# queueless.

**Less waiting. More living.**

QueueLess is a responsive virtual queue website for businesses and their customers, with India as the initial market. Customers scan a QR code or open a link, join from their browser, and follow their turn without creating an account. Businesses create and run queues and can show the current token on a public display.

**Project status** · Phase 7.5 refactoring and local verification. Hosted Supabase and the real-device pilot are release gates.

| Feature | What it does |
| --- | --- |
| Zero Install | Lets customers join from a QR code or browser link. |
| Smart Arrival | Suggests when to arrive based on queue movement and an early-arrival buffer. |
| Queue Pulse | Shows turn progress, delays and connection status. |
| QueueCast | Displays the current token on a public screen. |
| FlexTurn | Lets a customer ask to move to the back, subject to business approval. |

## Project guide

| Document | Use it for |
| --- | --- |
| [AGENTS.md](AGENTS.md) | Working agreements for coding agents |
| [Product requirements](docs/PRD.md) | Journeys, queue policies, acceptance criteria, and open decisions |
| [Design](docs/DESIGN.md) | Screen inventory, theme tokens, responsive behaviour, and accessibility |
| [Architecture](docs/ARCHITECTURE.md) | System boundaries, security, real-time behaviour, and testing |
| [Database](docs/DATABASE.md) | Relationships, constraints, transactions, and state transitions |
| [API](docs/API.md) | Versioned HTTP, authentication and polling contracts |
| [Roadmap](docs/ROADMAP.md) | Seven days of implementation priorities and acceptance gates |

## Stack

- Frontend with React, TypeScript, Vite, Tailwind CSS, React Router, Lucide React and the official Supabase JavaScript client. Owner sessions stay in memory; only the public Supabase URL and publishable key are exposed to browser code.
- Backend with Python, FastAPI, SQLAlchemy, Alembic and Psycopg 3. Supabase-hosted PostgreSQL is authoritative for persisted owner/business/queue records. FastAPI verifies Supabase JWTs and enforces ownership.
- Deployment target is Vercel for the frontend and Render or equivalent for FastAPI. Local development uses two processes, Vite and FastAPI, with managed services added remotely as features need them.
- Testing with Pytest, Vitest, and Playwright.

## Supabase development setup

Phase 4 does not create a Supabase project or apply a hosted migration. Use an existing, authorised development project and a separate test project. The app starts without hosted credentials, but authentication and database-backed endpoints stay unavailable until configured.

1. In the Supabase Dashboard for your development project, open **Project Settings → API**. Copy the **Project URL** and **publishable key** (the `sb_publishable_...` key). Put them in `frontend/.env` as `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. These are public client settings. Do not use a secret/service-role key here.
2. In **Authentication → URL Configuration**, add the exact local callback `http://127.0.0.1:5173/login` and, if you also use localhost, `http://localhost:5173/login` to the allowed redirect URLs.
3. In **Project Settings → Database**, download the project's CA certificate to `backend/certs/supabase-root-ca.crt`. The file is ignored by Git. Set `QUEUELESS_DATABASE_SSLROOTCERT=./certs/supabase-root-ca.crt` in `backend/.env`.
4. In the Supabase SQL Editor, use a generated, unique password to create the backend runtime role. Keep the password only in the backend `.env` and secrets manager:

   ```sql
   CREATE ROLE queueless_runtime LOGIN PASSWORD 'GENERATE-A-UNIQUE-PASSWORD'
     NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION;
   ```

   This role does not bypass RLS. The first Alembic migration grants it access only to the private QueueLess schema and creates owner-scoped policies.
5. In the Dashboard **Connect** dialog, copy the **Session pooler** connection settings (port `5432`). Set `QUEUELESS_DATABASE_URL` to the pooler URL using username `queueless_runtime.PROJECT-REF` and the generated runtime password. Set `QUEUELESS_MIGRATION_DATABASE_URL` separately to the session-pooler URL for the authorised migration role. Keep both values in `backend/.env`; do not commit them. URL-encode reserved password characters.
6. Copy the examples to create local files, then fill in the values locally:

   ```powershell
   if (-not (Test-Path .\frontend\.env)) { Copy-Item .\frontend\.env.example .\frontend\.env }
   if (-not (Test-Path .\backend\.env)) { Copy-Item .\backend\.env.example .\backend\.env }
   ```
## Start locally on Windows

Use Node.js 22.12 or newer from an LTS line with npm. Run the frontend server to try the landing page and demo. Start FastAPI with Python 3.13 when you want to check backend connectivity or run the full browser suite. On a fresh backend setup, use the `py` launcher to create a virtual environment. In this workspace you can use the existing `.venv` directly. Start each server from its own PowerShell terminal at the QueueLess repository root.

In terminal 1, install the backend dependencies and start FastAPI.

```powershell
Set-Location .\backend
if (-not (Test-Path .\.venv\Scripts\python.exe)) { py -3.13 -m venv .venv }
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --reload-dir app --host 127.0.0.1 --port 8000
```

In terminal 2, install the frontend dependencies and start Vite.

```powershell
Set-Location .\frontend
npm.cmd ci
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
npm.cmd run dev
```

Open [the landing page](http://127.0.0.1:5173/) or [the standalone demo](http://127.0.0.1:5173/demo). For FastAPI connectivity, open [Development status](http://127.0.0.1:5173/dev/status) and look for **Backend connected**. [The direct health endpoint](http://127.0.0.1:8000/api/health) returns `{"status":"ok"}`. On later runs, enter each folder and rerun its server command. The backend's reload watcher is scoped to `app/` to avoid scanning the virtual environment. Stop either server with Ctrl+C.

## How the pieces fit

| Location | Purpose |
| --- | --- |
| `frontend/src/main.tsx` and `frontend/src/SiteLayout.tsx` | Register the routes and provide shared navigation and footer. |
| `frontend/src/styles.css`, `frontend/src/ui.tsx`, and `frontend/src/theme.tsx` | Define design tokens, reusable controls, and the horizontal theme switch with light mode as the default. |
| `frontend/src/demo/` | Shares the same simulated queue rules between customer and business views. State lives in page memory and resetting or reloading returns to the sample. |
| `frontend/src/PortalPages.tsx`, `PortalFrame.tsx` | Business account, onboarding, settings, legal pages and shared page layout. |
| `frontend/src/SamplePages.tsx` | Browser-only sample tickets and displays, loaded on demand. |
| `frontend/src/LiveQueue.tsx`, `OwnerQueues.tsx`, `SnapshotFeedback.tsx` | Live customer and business screens share loading, stale data and error feedback. |
| `frontend/src/api/useSnapshot.ts` | Schedules a single read at a time, isolates snapshots by session and path, and respects retry delays. |
| `backend/app/queue_engine.py`, `backend/app/api/queues.py` | The API checks access and controls transactions. The engine allocates tokens under the queue lock and calculates position, Pulse and arrival guidance. |
| `frontend/src/services/prototype.ts` | Sample queue state used by the legacy sample customer and display routes. Live queues use FastAPI. |
| `frontend/src/DevelopmentPage.tsx` | Shows the API connection status and lets you retry. |
| `frontend/src/api/health.ts` | Sends the HTTP request and checks the returned JSON. |
| `frontend/vite.config.ts` | Runs the frontend dev server and forwards `/api` requests to FastAPI. |
| `backend/app/main.py` | Creates the FastAPI application, sets up CORS, and attaches the health router. |
| `backend/app/config.py` and `backend/app/api/health.py` | Read backend settings and define the liveness endpoint. |
| `backend/app/db/models.py`, `backend/app/db/session.py`, `backend/migrations/` | Define private PostgreSQL tables, bounded connections and versioned schema migration. |
| `backend/app/security/auth.py` and `backend/app/api/owner.py` | Verify Supabase tokens and implement owner-scoped profile, business and queue creation endpoints. |
| `frontend/src/auth/` and `frontend/src/api/owner.ts` | Manage the in-memory Supabase browser session and call authenticated FastAPI routes. |
| `backend/tests/`, `frontend/src/api/health.test.ts`, `frontend/e2e/` | Test API behaviour, frontend request handling and a real browser journey. |

An HTTP `GET` asks a server for information. The browser requests `/api/health` from the same address that loaded the page. Vite acts as a **proxy**, forwarding that request to FastAPI on port 8000 and passing the response back. FastAPI replies with HTTP `200` and a small JSON object. The page checks both before reporting success. This endpoint confirms that the API process responds. Owner APIs return a safe service-unavailable response when Supabase or database configuration is missing.

Environment variables are settings that can vary by machine. `frontend/.env` can set `QUEUELESS_API_TARGET` to change where Vite forwards requests. The setting stays on the Vite server. `backend/.env` can set `QUEUELESS_CORS_ORIGINS` to a comma-separated list of exact browser origins, including the port. CORS lets those origins read responses when they call FastAPI directly. The normal proxied request uses the same origin as the page. Real environment values take precedence over `.env` files. Restart the affected server after editing a setting. Git ignores local `.env` files and tracks the examples.

`frontend/.env.example` contains only public Supabase settings and the local proxy target. `backend/.env.example` has placeholders for the project URL, publishable key, JWT compatibility secret, runtime and migration database URLs, and CA path. Keep runtime, migration and dedicated test project credentials separate. `VITE_` variables are bundled into the browser, so never place database URLs, JWT secrets, or Supabase secret/service-role keys there.

`frontend/package.json` lists frontend dependencies and scripts. `package-lock.json` records the exact dependency tree, and `npm.cmd ci` installs it. Python's `.venv` keeps backend libraries separate from other projects. `requirements.txt` pins direct runtime packages, and `requirements-dev.txt` adds test and formatting tools. Python's transitive dependencies resolve at install time.

## Run checks

In `backend`, use the virtual environment's Python executable.

```powershell
.\.venv\Scripts\python.exe -m pytest
.\.venv\Scripts\python.exe -m ruff check .
.\.venv\Scripts\python.exe -m ruff format --check .
```

In `frontend`, build and run the TypeScript checks, unit tests, formatter check and browser tests. Install just headless Chromium for Playwright once. Vitest and Playwright each use one worker. Browser tests start their own servers on ports 14174 and 18002 and use the backend virtual environment created above. Run the suites sequentially on a constrained laptop.

```powershell
npm.cmd run build
npm.cmd test
npm.cmd run format:check
npx.cmd playwright install chromium --only-shell
npm.cmd run test:e2e
```

Use `npm.cmd run format` in `frontend` and `.\.venv\Scripts\python.exe -m ruff format .` in `backend` to apply formatting.

## Phase 5 PostgreSQL integration checks

The queue API and live customer and QueueCast pages use the managed database. Open the owner queue management page to share its public join QR or open QueueCast.

On an explicitly authorised, dedicated test project, apply all migrations and onboard a fixture owner before running the queue integration test. Use the restricted runtime connection for `QUEUELESS_TEST_DATABASE_URL` and set `QUEUELESS_TEST_OWNER_ID` to that owner's UUID. Configure the CA path as above and set `QUEUELESS_RUN_POSTGRES_TESTS=1` for the current PowerShell session. From `backend` run `.\.venv\Scripts\python.exe -m pytest tests/test_queue_engine.py -q`. The test creates isolated fixture queues and tickets and leaves those records in the test project. It substitutes the verified owner identity at the API boundary while using real PostgreSQL transactions and RLS.

Local rate limits are per API process and use the client address resolved by the server. Configure trusted proxy forwarding and shared ingress limits before running multiple processes. Supabase Auth applies sign-in and sign-up limits at the provider.


## Phase 6 browser verification

The public demo remains at `/demo`. Owners manage real queues at `/app`. A queue management page provides a reusable public join link, a locally generated QR code and a separate QueueCast link. Use an HTTPS address the phone can reach when scanning from another device.

The browser integration test uses one owner context, two customer contexts and a public display context. Its Auth and API fixtures exercise the browser flow before hosted setup. Use the PostgreSQL suite above for database concurrency and permissions.

Queue management polls every four seconds and the dashboard every 30 seconds. Customer tickets poll every four seconds and speed up to 2.5 seconds with one or zero people ahead. Completed and cancelled tickets stop scheduled polling. Missed tickets keep polling for recall. QueueCast polls every three seconds. Hidden tabs stop scheduled polling and refresh when visible. Customers should keep the ticket page open for turn alerts and can enable sound with a button.



## Deployment and pilot

Use the [deployment runbook](docs/DEPLOYMENT.md) for the Vercel and Render manifests, hosted environment variables, restricted CORS and the Supabase migration sequence. See [SECURITY.md](SECURITY.md) for the threat model and remaining limitations, the [pilot checklist](docs/PILOT.md) for the real-device go/no-go checks, and the [interview guide](docs/INTERVIEW.md) for the architecture discussion.

Browser fixtures test the UI and API contracts. Hosted registration, provider Auth, concurrency, RLS, cross-tenant checks and physical QR scanning must pass on a dedicated approved setup. Check the deployed HTTPS, CSP and SPA behaviour before inviting users. The liveness endpoint checks the API process.

## Run the local showcase

From `frontend`, install the visible browser once with `npx.cmd playwright install chromium --no-shell`. Then run this in PowerShell.

```powershell
$env:QUEUELESS_SHOWCASE = '1'
try { npm.cmd run test:e2e -- live-integration.spec.ts --grep 'owner, two customers' --headed }
finally { Remove-Item Env:QUEUELESS_SHOWCASE }
```

Playwright opens an owner queue, two customer tickets and QueueCast in separate browser sessions, then pauses with the screens open. On the first ticket, select **Request a later turn**, then approve it in the owner window. Call the next ticket, start service and complete it. Switch to the customer and QueueCast windows to see their updates. Resume the Playwright Inspector to close the session.

The showcase uses sample data held by the browser test fixture. It exercises the app screens without hosted database migrations. Its QR and links target the local test server, so use the customer windows that the showcase opens. The public landing simulation is still available at `/demo`.

### Phase 7 local performance baseline

Lighthouse 12.8.2 on the local Windows laptop served the production landing build from a plain static server. The final simulated mobile run scored 85 for performance and 100 for accessibility, with 3.3 s LCP and 170 ms Total Blocking Time. The performance score remains below the target of 90. The static server did not model production compression or caching. These scores apply only to the landing page and do not replace manual accessibility testing. Initial production landing assets measured approximately 96.11 kB gzip for JavaScript and 7.20 kB gzip for CSS. The portal stylesheet, queue tools and QR encoder load on demand.

### Phase 7.5 local verification

The pre-refactor snapshot includes the local showcase. Vite reported 96.23 kB of initial JavaScript before the split and 95.67 kB afterward, both compressed. Across all routes, compressing each generated JavaScript file separately yielded 182,620 and 184,069 bytes respectively. CSS stayed at 10,358 bytes. The additional chunks allow customers to load live screens independently of sample pages and business authentication.

The simulated mobile Lighthouse 12.8.2 run on the local static build scored 89 for performance and 100 for accessibility, with 3.06 s LCP and 49 ms Total Blocking Time. This single run remains below the performance target of 90. Check the deployed site and real devices during the pilot.

Pytest passed 40 tests with one hosted test skipped. Vitest passed 11 and Playwright passed 12. The browser suite uses local fixtures. The PostgreSQL query test compiles the statement and checks its parameters. Actual query timing, hosted Auth, permissions and concurrent transactions require the dedicated test project.
