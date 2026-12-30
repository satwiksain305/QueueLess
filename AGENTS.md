# Working on QueueLess

Before changing code, read [README.md](README.md) and the current phase in [the roadmap](docs/ROADMAP.md). Read the relevant specifications before implementation.

| Change | Specifications |
| --- | --- |
| Product behaviour, feature scope, acceptance criteria | [PRD](docs/PRD.md) |
| Screens, brand, responsive layouts, accessibility | [Design](docs/DESIGN.md) and [PRD](docs/PRD.md) |
| Backend boundaries, authentication, real-time updates, testing | [Architecture](docs/ARCHITECTURE.md) and [API](docs/API.md) |
| Storage, migrations, concurrency, ticket transitions | [Database](docs/DATABASE.md), [API](docs/API.md), and [Architecture](docs/ARCHITECTURE.md) |

- Complete the approved phase in small, verifiable changes. Check the working tree first, preserve existing work, and avoid unrelated changes. Keep the landing-page demo client-only. Start the hosted business setup after maintainer approval.
- Keep local development to the Vite and FastAPI servers. Use hosted Supabase for PostgreSQL and Auth. The official Supabase JavaScript client may receive only the public URL and publishable key; keep session tokens in memory and never store passwords. Verify bearer tokens on FastAPI and enforce ownership from verified claims. Keep PostgreSQL authoritative, put queue rules in backend domain services, and keep mutations and integrity checks in one transaction. Keep app tables in a private schema with RLS enabled and no browser-facing grants.
- Use React hooks and Context, scoped HTTP polling, and CSS and lightweight SVG for motion. Justify each new dependency against the feature that needs it. Docker, local PostgreSQL, Redis, microservices, background workers, heavy UI and animation libraries, and custom business password storage or hashing are outside the approved stack. Revisit WebSockets only with measured evidence and approval.
- Update affected specifications together when an approved decision changes a contract. Surface ambiguities that affect behaviour, safety, or release readiness. Document reversible assumptions where they matter.
- Test completed features through their normal entry points. Use Pytest for backend rules and PostgreSQL integration, Vitest for frontend logic and key interactions, and Playwright for core browser journeys. Include a regression test when a change touches a queue invariant or access boundary. Report checks run and any gaps.
- Before a refactor, preserve pending edits in a local rollback point and record the baseline. Run resource-intensive checks sequentially on Windows. Compare the initial route and total compressed assets separately. Check that sample routes and owner authentication stay out of live customer downloads.
- Explain important concepts in beginner-friendly language. Describe what changed, why it matters, and how to verify it. Define unfamiliar terms when they first matter.
- Keep database passwords, migration credentials, JWT secrets and privileged keys on the backend and out of the repository, frontend bundle, fixtures, logs and demos. Never create hosted resources or run hosted migrations unless the user explicitly authorizes that action. Run database and Auth integration tests only against a dedicated hosted test project. Use clearly labelled simulated data and avoid invented testimonials, adoption metrics, or partnerships.
