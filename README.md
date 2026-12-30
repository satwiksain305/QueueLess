# QueueLess

**Less waiting. More living.**

[Try the registration-free demo](https://queueless-staging.vercel.app/demo) · [Live staging site](https://queueless-staging.vercel.app/) · [Business sign-in](https://queueless-staging.vercel.app/login)

Customers waiting in a physical line have to stay nearby to keep their place. QueueLess lets them step away and follow their turn on a phone. Staff manage a single service counter per queue and call tokens on a shared display.

**Status** · Deployed, functional MVP. Feature development is frozen pending real-device and account-isolation checks.

![Business dashboard with an open sample café queue](docs/screenshots/dashboard.jpg)

## Features

| Feature | What it does |
| --- | --- |
| Zero Install | Lets customers join from a QR code or browser link. |
| Smart Arrival | Suggests when to arrive based on queue movement and an early-arrival buffer. |
| Queue Pulse | Shows turn progress, delays and connection status. |
| QueueCast | Displays the current token on a public screen. |
| FlexTurn | Lets a customer ask to move to the back, subject to business approval. |

In the demo, join as a customer, switch to Business and advance the queue. Reset to start over. The simulation stays in browser memory and cannot change live queues.

## How it works

| Layer | Implementation |
| --- | --- |
| Browser | React, TypeScript, Vite, Tailwind CSS, React Router and Lucide on Vercel. Hooks and Context manage screen state. |
| API | Python and FastAPI on Render. One application handles owner actions, guest tickets and public displays. |
| Storage | Supabase PostgreSQL, SQLAlchemy and Psycopg. Alembic versions the schema. |

- **Ownership.** Supabase Auth handles passwords. FastAPI verifies owner tokens and checks business ownership. Row-level security protects the private application schema.
- **Tickets.** One owner can run a business with multiple queues. Each ticket belongs to a queue and is linked to a guest session. A random credential grants access. The public token number cannot unlock a ticket.
- **Concurrency.** A transaction locks the queue row before allocating a token. Unique constraints prevent duplicates. Idempotency keys identify retries. Only one ticket can be called or in service per queue.
- **Fairness.** Service position determines first-in, first-out order. An approved FlexTurn moves a ticket behind everyone waiting while keeping its number. Queue events record changes.
- **Updates.** Ticket pages poll every four seconds, or 2.5 seconds near the front. Hidden tabs pause scheduled polling. Keep the ticket open for turn alerts.

[Architecture diagram](docs/ARCHITECTURE.md#request-flow) · [Database design](docs/DATABASE.md) · [API](docs/API.md) · [Security review](SECURITY.md)

## Screenshots

Local Playwright showcase with simulated data. Analytics values illustrate the interface only.

| Landing page | QueueCast |
| --- | --- |
| ![Interactive landing page](docs/screenshots/landing.jpg) | ![Public display with upcoming tokens](docs/screenshots/queuecast.jpg) |

[Mobile ticket](docs/screenshots/ticket.jpg) · [Analytics](docs/screenshots/analytics.jpg)

## Run locally

Use Node.js 22.12 or newer on an LTS line. From the repository root in PowerShell, start the demo.

```powershell
Set-Location .\frontend
npm.cmd ci
npm.cmd run dev
```

Open the [local demo](http://127.0.0.1:5173/demo). For live workflows, follow [Windows setup and test commands](docs/DEVELOPMENT.md) to start FastAPI with Python 3.13 and configure Supabase. Keep database credentials on the backend.

## Verification

| Check | Latest recorded result |
| --- | --- |
| Pytest | 41 passed including hosted PostgreSQL integration |
| Vitest and Playwright | 11 unit and 13 browser tests passed |
| Landing page | Seven widths from 320 to 1920 px checked for horizontal overflow |
| Mobile Lighthouse on staging | Performance 94, 99, 95 (median **95**). Accessibility **100** on all three runs. |
| Style and layout work | 1,807 ms in the pre-fix run to 610 ms post-release median |

These are lab measurements. The [release record](docs/DEPLOYMENT.md) includes timing details and rollback instructions. Final stabilisation added no dependencies or hosting costs.

## Known limits

Render's free service can sleep, delaying initial requests. The original QueueCast timeout remains unexplained. Later checks passed. Physical QR scanning and isolation between two real owners remain on the [pilot checklist](docs/PILOT.md).

## Repository guide

- [Frontend](frontend/src) · [Backend](backend/app) · [Database migrations](backend/migrations)
- [Product](docs/PRD.md) · [Design](docs/DESIGN.md) · [Project status](docs/ROADMAP.md)
- [Interview guide](docs/INTERVIEW.md) · [Résumé bullets, demo and screenshot checklist](docs/PORTFOLIO.md) · [Contributor instructions](AGENTS.md)
