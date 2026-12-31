# QueueLess

**Keep your place in line. Get your time back.**

QueueLess lets customers join a queue from their phone, step away and see when to return. A café, clinic or service desk can run the line from one dashboard. Customers scan a QR code or open a link to get a ticket in their browser. They need neither an app nor an account.

[Try the interactive demo](https://queueless-staging.vercel.app/demo) · [Visit the live site](https://queueless-staging.vercel.app/) · [Business sign-in](https://queueless-staging.vercel.app/login)

QueueLess is a working MVP deployed to staging for one service counter per queue. The demo uses sample data in your browser. Business queues use a hosted database.

## Installation

### Run the demo locally

1. Install [Git](https://git-scm.com/downloads) and [Node.js](https://nodejs.org/) 22.12 or newer on a supported LTS release. Node includes npm, which installs the frontend packages.
2. Open a terminal and clone the project.

   ```sh
   git clone https://github.com/satwiksain305/QueueLess.git
   cd QueueLess/frontend
   ```

3. Install the locked dependencies and start Vite, the local web server.

   ```sh
   npm ci
   npm run dev
   ```

4. Open [the local demo](http://127.0.0.1:5173/demo). Press **Ctrl+C** in the terminal to stop the server. On Windows PowerShell, use `npm.cmd` if PowerShell blocks the npm script.

### Run the full app on Windows

1. Install [Python 3.13](https://www.python.org/downloads/) with the Windows Python launcher. Use an authorised Supabase development project for authentication and PostgreSQL.
2. Open a second PowerShell terminal in the repository root. Create an isolated Python environment and install the backend packages.

   ```powershell
   Set-Location .\backend
   py -3.13 -m venv .venv
   .\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
   ```

3. Create local configuration files. These commands preserve existing settings.

   ```powershell
   if (-not (Test-Path .env)) { Copy-Item .env.example .env }
   if (-not (Test-Path ..\frontend\.env)) { Copy-Item ..\frontend\.env.example ..\frontend\.env }
   ```

4. Add the Supabase project URL and publishable key to both files using the names in each template. Leave `VITE_QUEUELESS_API_ORIGIN` empty so Vite forwards local API requests to FastAPI. Add `http://127.0.0.1:5173/login` to the Supabase Auth redirect list.
5. Follow the [Supabase setup guide](docs/DEVELOPMENT.md#connect-a-development-supabase-project) to download the database certificate and configure separate runtime and migration connections. Keep database credentials in `backend/.env` only. For a new database, confirm the target and approval before applying the [Alembic migrations](docs/DEPLOYMENT.md#1-supabase).
6. Start FastAPI from `backend`.

   ```powershell
   .\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --reload-dir app --host 127.0.0.1 --port 8000
   ```

7. Restart the frontend with `npm run dev` so it reads the new settings. Check [API health](http://127.0.0.1:8000/api/health), then [sign in locally](http://127.0.0.1:5173/login) and open the dashboard to verify database access.

## Key features

- **Zero Install** gives customers a browser ticket from a QR code or shared link.
- **Smart Arrival** suggests when to return based on the line, service pace and a buffer for arriving early.
- **Queue Pulse** shows whether the line is moving steadily, speeding up or running behind.
- **FlexTurn** lets a customer ask once for a later turn. If staff approve, the customer keeps their number and moves behind everyone waiting.
- **QueueCast** shows the current and upcoming tokens on a shared screen without exposing private ticket details.

Staff can pause new arrivals, call the next customer, recall a missed turn and review waiting times, service duration and completion rates.

## Usage examples

### Try both sides of a queue

1. Open the [demo](https://queueless-staging.vercel.app/demo), select **Customer** and choose **Join queue**.
2. Switch to **Business** and select **Advance queue**.
3. Return to **Customer** to see the updated position. Choose **Reset** to start over.

### Run a café queue

A café owner creates a queue, opens it and shares its QR code. A customer joins from a phone and sees one person ahead. While the customer steps away, staff call the next token and start service. The customer keeps the ticket tab open for updates and the turn alert.

![Business dashboard showing an open sample café queue](docs/screenshots/dashboard.jpg)

[Landing page](docs/screenshots/landing.jpg) · [Mobile ticket](docs/screenshots/ticket.jpg) · [QueueCast](docs/screenshots/queuecast.jpg) · [Analytics](docs/screenshots/analytics.jpg)

Screenshots use simulated data from the local Playwright showcase.

## API reference

The local API runs at `http://127.0.0.1:8000`. Product routes use `/api/v1`. Send JSON with `Content-Type: application/json` for requests with a body. The [full API reference](docs/API.md) covers request fields, responses, errors and polling.

| Endpoint | Access | Result |
| --- | --- | --- |
| `GET /api/health` | Public | API process status |
| `GET /api/v1/public/queues/{join_code}` | Public | Business name, queue name and intake status |
| `GET /api/v1/public/cast/{cast_code}` | Public | Current and upcoming tokens |
| `POST /api/v1/public/customer-session` | Public | Private guest credential and expiry |
| `POST /api/v1/public/queues/{join_code}/join` | Guest + key | New or existing ticket |
| `GET /api/v1/tickets/{ticket_id}` | Ticket owner | Position, wait estimate and status |
| `POST /api/v1/tickets/{ticket_id}/flexturn` | Ticket owner + key | Request a later turn |
| `GET /api/v1/queues` | Business owner | Owned queues |
| `POST /api/v1/queues` | Business owner + key | Create a closed queue |
| `POST /api/v1/queues/{queue_id}/call-next` | Business owner + key | Call the next waiting ticket |

**Authentication.** Send `Authorization: Bearer <token>` with the Supabase access token for business operations or the guest credential for customer operations. Keep credentials private. A display number alone grants no access.

**Safe retries.** Routes marked **key** require an `Idempotency-Key` header containing a UUID. Reuse the same key and body when retrying a request so a lost response cannot create a second ticket.

### Example request and response

Run this in PowerShell with FastAPI running. The health check needs no credentials.

```powershell
curl.exe http://127.0.0.1:8000/api/health
```

HTTP 200

```json
{"status":"ok"}
```

For a guest joining an open queue, send `{}` to the join endpoint with the guest credential and a fresh key. A new ticket returns HTTP 201 with a receipt like this sample.

```json
{
  "queue_id": "11111111-1111-4111-8111-111111111111",
  "queue_version": 3,
  "ticket_id": "22222222-2222-4222-8222-222222222222",
  "token": "002",
  "status": "waiting"
}
```

## How QueueLess works

React, TypeScript, Vite and Tailwind CSS power the frontend on Vercel. FastAPI runs on Render. Supabase Auth handles passwords. FastAPI verifies owner identity and checks business ownership. PostgreSQL protects the private application tables with row-level security.

SQLAlchemy locks the queue row during ticket allocation so simultaneous joins take turns. Unique constraints prevent duplicate numbers. The queue serves customers in order of position, which can change after a FlexTurn. Alembic tracks schema changes.

[Architecture diagram](docs/ARCHITECTURE.md#request-flow) · [Database design](docs/DATABASE.md) · [Security review](SECURITY.md)

## Verification and limits

- **Latest recorded tests** include 41 passing backend tests with hosted PostgreSQL integration, 11 frontend unit tests and 13 browser tests. [Run the checks](docs/DEVELOPMENT.md#run-checks)
- **Mobile Lighthouse** recorded a median performance score of 95 and accessibility of 100 across three staging runs. Style and layout work fell from 1,807 ms in the baseline to a 610 ms median. The landing page passed overflow checks at seven widths from 320 to 1920 px. [Release measurements](docs/DEPLOYMENT.md)
- **Live updates** depend on periodic requests. Visible tickets refresh every four seconds, or 2.5 seconds near the front. Hidden tabs pause scheduled updates.
- **Pilot checks** still include physical QR scans and isolation between two real business accounts. Render's free service can take time to wake up. The original intermittent QueueCast timeout remains unexplained. [Pilot checklist](docs/PILOT.md)

[Project status](docs/ROADMAP.md) · [Contributor guide](AGENTS.md) · [Interview guide](docs/INTERVIEW.md) · [Portfolio and demo script](docs/PORTFOLIO.md)
