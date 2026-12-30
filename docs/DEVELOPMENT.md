# Local development

Run commands from the repository root unless a folder is specified. The landing page and simulation work without hosted credentials.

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

## Connect a development Supabase project

Use an authorised development project. Keep production data separate. Configure the local files created above and restart both servers after changes.

1. In the Supabase Dashboard for your development project, open **Project Settings → API**. Copy the **Project URL** and **publishable key** (the `sb_publishable_...` key). Put them in `frontend/.env` as `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. These are public client settings. Do not use a secret/service-role key here.
2. In **Authentication → URL Configuration**, add the exact local callback `http://127.0.0.1:5173/login` and, if you also use localhost, `http://localhost:5173/login` to the allowed redirect URLs.
3. In **Project Settings → Database**, download the project's CA certificate to `backend/certs/supabase-root-ca.crt`. The file is ignored by Git. Set `QUEUELESS_DATABASE_SSLROOTCERT=./certs/supabase-root-ca.crt` in `backend/.env`.
4. In the Supabase SQL Editor, use a generated, unique password to create the backend runtime role. Keep the password only in the backend `.env` and secrets manager:

   ```sql
   CREATE ROLE queueless_runtime LOGIN PASSWORD 'GENERATE-A-UNIQUE-PASSWORD'
     NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION;
   ```

   This role does not bypass RLS. The first Alembic migration grants it access only to the private QueueLess schema and creates owner-scoped policies.
5. In the Dashboard **Connect** dialog, copy the **Session pooler** connection settings (port `5432`). Set `QUEUELESS_DATABASE_URL` to the pooler URL using username `queueless_runtime.PROJECT-REF` and the generated runtime password. Set `QUEUELESS_MIGRATION_DATABASE_URL` separately to the session-pooler URL for the authorised migration role. Keep both values in `backend/.env`. Do not commit them. URL-encode reserved password characters.

Set the same project URL and publishable key in backend/.env using QUEUELESS_SUPABASE_URL and QUEUELESS_SUPABASE_PUBLISHABLE_KEY. Use the [deployment runbook](DEPLOYMENT.md) for the migration sequence. Only run migrations on an approved target.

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

## Hosted PostgreSQL checks

On an explicitly authorised, dedicated test project, apply all migrations and onboard a fixture owner before running the queue integration test. Use the restricted runtime connection for `QUEUELESS_TEST_DATABASE_URL` and set `QUEUELESS_TEST_OWNER_ID` to that owner's UUID. Configure the CA path as above and set `QUEUELESS_RUN_POSTGRES_TESTS=1` for the current PowerShell session. From `backend` run `.\.venv\Scripts\python.exe -m pytest tests/test_queue_engine.py -q`. The test creates isolated fixture queues and tickets and leaves those records in the test project. It substitutes the verified owner identity at the API boundary while using real PostgreSQL transactions and RLS.

Local rate limits are per API process and use the client address resolved by the server. Configure trusted proxy forwarding and shared ingress limits before running multiple processes. Supabase Auth applies sign-in and sign-up limits at the provider.

## Browser verification

The public demo remains at `/demo`. Owners manage real queues at `/app`. A queue management page provides a reusable public join link, a locally generated QR code and a separate QueueCast link. Use an HTTPS address the phone can reach when scanning from another device.

The browser integration test uses one owner context, two customer contexts and a public display context. Its Auth and API fixtures exercise the browser flow before hosted setup. Use the PostgreSQL suite above for database concurrency and permissions.

Queue management polls every four seconds and the dashboard every 30 seconds. Customer tickets poll every four seconds and speed up to 2.5 seconds with one or zero people ahead. Completed and cancelled tickets stop scheduled polling. Missed tickets keep polling for recall. QueueCast polls every three seconds. Hidden tabs stop scheduled polling and refresh when visible. Customers should keep the ticket page open for turn alerts and can enable sound with a button.

## Run the local showcase

From `frontend`, install the visible browser once with `npx.cmd playwright install chromium --no-shell`. Then run this in PowerShell.

```powershell
$env:QUEUELESS_SHOWCASE = '1'
try { npm.cmd run test:e2e -- live-integration.spec.ts --grep 'owner, two customers' --headed }
finally { Remove-Item Env:QUEUELESS_SHOWCASE }
```

Playwright opens an owner queue, two customer tickets and QueueCast in separate browser sessions, then pauses with the screens open. On the first ticket, select **Request a later turn**, then approve it in the owner window. Call the next ticket, start service and complete it. Switch to the customer and QueueCast windows to see their updates. Resume the Playwright Inspector to close the session.

The showcase uses sample data held by the browser test fixture. It exercises the app screens without hosted database migrations. Its QR and links target the local test server, so use the customer windows that the showcase opens. The public landing simulation is still available at `/demo`.
