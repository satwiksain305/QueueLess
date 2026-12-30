# Project status and roadmap

## Phase 9B · Project closure

The functional MVP is deployed to [HTTPS staging](https://queueless-staging.vercel.app). Feature work is frozen. A broader release depends on the [pilot gates](PILOT.md).

| Milestone | Outcome |
| --- | --- |
| 8A–8B | Connected Supabase Auth and PostgreSQL, applied three migrations and exercised core queue workflows. |
| 8C | Deployed the frontend to Vercel and FastAPI to Render. |
| 9A–9A.1 | Polished the portal and tickets, improved responsive sizing and verified the [staging release](DEPLOYMENT.md). |
| 9B | Verified 34 deployed frontend source files against `3219821`. Added [portfolio materials](PORTFOLIO.md) and documented open checks. |

## Original seven-day plan

Phase 0 is the documentation checkpoint. Days 1–7 start after maintainer approval. Each day is an implementation slice with an acceptance gate. A failed gate carries forward as the next priority. The schedule targets a pilot candidate and does not commit to a public launch date.

## Phase 0 · Specification and approval

**Priority** · Agree on the customer and owner journeys, one-counter rules, data model, security boundaries and milestones.

**Acceptance** · All eight requested Markdown files are present. Routes, state transitions and data boundaries agree across documents. The design covers both themes, responsive layouts and accessibility. Open product and release decisions are recorded.

## Day 1 · Development foundation

**Priority** · Scaffold `frontend/` and `backend/` with React, TypeScript, Vite, Tailwind CSS, React Router and FastAPI. Add environment examples, a minimal development page, the API liveness endpoint, local CORS, formatters and test runners. Document exact Windows PowerShell commands.

**Acceptance** · A fresh local checkout can install dependencies, start both apps and see the frontend reach `GET /api/health`. Example configuration contains local defaults. The frontend builds, and Pytest, Vitest and a Playwright browser smoke test cover the connection. The route shell follows the system theme.

## Phase 1 revision · Lightweight architecture checkpoint

**Priority** · Keep the two-server health check working, cap local test concurrency, and align the specifications on hosted Supabase, HTTP polling, and the Vercel and Render deployment target.

**Acceptance** · Startup and available checks work using the existing toolchain and local settings. The repository needs zero hosted credentials for this phase's checks. Product scope and design stay aligned with the original requirements.

## Phase 2 · Design system and interactive landing page

**Priority** · Build the shared theme, public landing page and standalone demo. Move the existing API health page to `/dev/status`.

**Acceptance** · Both public routes work with only Vite. The landing page introduces all five features. Customers can join and advance a sample queue and switch to the business view. Reset and reload restore the demo without touching production data. Keyboard navigation, mobile reflow, theme persistence and the production build pass their checks. The hosted business setup awaits approval.

## Phase 3 · Complete frontend website prototype

**Priority** · Use the Phase 2 design system to make public, business, customer and QueueCast routes reviewable. Keep typed sample data behind a replaceable frontend service boundary. Clearly label simulated authentication and queue data. Do not add backend authentication or database behaviour in this phase.

**Acceptance** · Public login, registration and draft legal pages, onboarding, dashboard, queue list/create/manage, FlexTurn review, analytics and settings are reachable. Customers can join, follow a ticket, request FlexTurn and cancel; business actions move a sample ticket through service. QueueCast displays the shared sample queue. Loading/error feedback, empty and terminal states, mobile reflow, theme consistency and keyboard labels are checked. No password or customer data is persisted. Production build, Vitest and Playwright journeys pass. QR output must be a scannable code or clearly identified as a non-QR preview with a working copyable join link.

## Phase 4 · Managed PostgreSQL database and authentication

**Priority** · Add the private SQLAlchemy schema and initial Alembic migration, Supabase browser Auth using public project settings, FastAPI JWT verification, transaction-scoped owner RLS context, and owner profile/business/queue creation endpoints. Keep sessions in browser memory. Do not create a Supabase project or apply hosted migrations without explicit project authorization.

**Acceptance** · Unit tests reject missing, malformed, expired, wrong-issuer, wrong-audience and wrong-role tokens. API ownership tests show that one verified owner cannot read another owner's business. Models and migration include owner, business, queue, customer credential digest, ticket, queue event, FlexTurn and idempotency tables with scoped constraints and indexes. A confirmed hosted test project verifies schema migration, RLS grants and database constraints. Frontend build and tests work without credentials; authenticated browser journeys require a configured development project. No password or privileged key is persisted or bundled.

## Day 2 · Owner and business setup

**Priority** · Configure separate hosted Supabase environments and establish SQLAlchemy and Alembic. Integrate the official Supabase JavaScript client for sign-up, confirmation, login, memory-only refresh and logout. Verify bearer tokens in FastAPI, implement owner-scoped business onboarding and settings, and establish the authenticated route boundary. Begin the dashboard shell.

**Acceptance** · Migrate the private application schema in an isolated hosted test project. A new owner registers, verifies their email, creates a business and reloads into the dashboard. Verify token refresh, provider-session revocation, CSRF and cross-owner access. Confirm that privileged credentials and product data stay on the backend. Forms show accessible validation and loading states. Production enrolment and recovery require approval.

## Day 3 · Transactional queues and Zero Install

**Priority** · Implement queue migrations, create and list views, queue settings, open/pause/resume/close and public QR/link intake. Implement customer browser session and private ticket snapshots.

**Acceptance** · The owner opens a queue and a customer joins from its QR/link without personal details. Reload restores the ticket. Independent PostgreSQL connections verify unique concurrent tokens and one active ticket per established browser session. A repeated key returns the same receipt. Paused or closed queues reject new tickets. Unrelated sessions cannot retrieve another ticket.

## Day 4 · Live service and Queue Pulse

**Priority** · Implement owner calls and transitions, customer cancellation and terminal states, visible-view polling with backoff and in-page turn alerts.

**Acceptance** · One browser joins while a second calls, starts and completes a turn. Allow a polling response between transitions in the browser test and verify the called-turn announcement. Only one service slot can be occupied, including under competing calls. Invalid changes leave state intact. Hidden tabs pause polling, and the view reconciles after an outage or tab return.

## Day 5 · Smart Arrival, FlexTurn and QueueCast

**Priority** · Add estimates and delayed states, FlexTurn request and decision controls, and a responsive public display with full-screen support.

**Acceptance** · Deterministic tests cover the estimate fallback, near-turn threshold, delay and changing positions. Approving one request moves its ticket to the back and keeps its number. A call racing an approval resolves to a valid result and a resolved request. QueueCast updates in a separate browser and exposes only the public display fields. It shows a clear stale state during an outage.

## Day 6 · Complete public and business screens

**Priority** · Integrate account and legal navigation into the public site, build the responsive business dashboard and analytics, and finish the privacy and terms routes. Verify navigation, empty states, themes and keyboard flows.

**Acceptance** · The simulation runs and resets without network writes. All [specified screens](DESIGN.md#screen-inventory) are reachable through normal navigation for the appropriate role. Analytics match known fixtures across business time-zone date boundaries. Each public flow has usable loading, empty or failure feedback. Legal routes are present, with approved copy required before release.

## Day 7 · Verification and pilot readiness

**Priority** · Complete cross-browser Playwright journeys, PostgreSQL and security regressions, keyboard and screen-reader checks, mobile and slow-network checks, and operational readiness review.

**Acceptance** · Required suites pass. The owner-to-customer flow, FlexTurn and QueueCast work together on staging or an equivalent test environment. Verify the Vercel and Render proxy, cookies, cache behaviour and readiness. Restore a Supabase backup or an approved equivalent. Check polling latency and database load with representative traffic. Basic request and error logs work without leaking secrets. Public release requires approved account enrolment and recovery, privacy and terms, retention, hosting, capacity targets and support ownership.

## Phase 6 · Full-stack integration

**Priority** · Connect queue management, analytics and guest flows to FastAPI. Add locally generated QR codes, adaptive polling and in-page turn alerts with optional sound.

**Acceptance** · Separate browser sessions follow a queue through pause, resume, FlexTurn and completion. A restored connection refreshes stale snapshots. The isolated public demo still works. A dedicated hosted Supabase project is required to verify real Auth, database transactions and access policies.

## Phase 7 · Deployment preparation and pilot gates

**Priority** · Review trust boundaries, harden the API and browser configuration, prepare deployment manifests and measure the production landing bundle.

**Acceptance** · Local builds, security regressions and browser fixtures pass. Before a pilot, run the hosted test matrix, scan the QR with a phone, verify CSP and CORS on deployed domains, and complete the pilot checklist.

## Phase 7.5 · Refactoring and optimisation

**Priority** · Isolate sample routes, share snapshot feedback, consolidate queue calculations and reduce repeated reads. Preserve the existing API, schema and transaction boundaries.

**Acceptance** · Run the local suites and compare compressed assets against the pre-refactor build. Verify retry delays, token allocation and queue position. Record gaps in hosted verification before the pilot.
