# QueueLess technical interview guide

Start with the [one-minute walkthrough](PORTFOLIO.md#60-second-demonstration) and [architecture diagram](ARCHITECTURE.md#request-flow).

### What happens when two people join together?

FastAPI locks the same queue row for each allocation. The second transaction waits until the first finishes. Each transaction advances the counters and records the ticket and event together. Unique queue/token and queue/position pairs provide a database backstop. Unrelated queues have separate locks.

### What if the first response gets lost?

The client retries the same operation with the same idempotency key. The server checks the actor and request fingerprint, then returns the committed receipt. Reusing that key for a different command causes a conflict. A lock handles competing requests. The key identifies a repeated request.

### Why keep a token number and a service position?

Customers recognise a stable number. The position determines who goes next. In [queue_engine.py](../backend/app/queue_engine.py), an approved FlexTurn moves the ticket to the tail. A unique request per ticket prevents repeated deferrals. A partial unique index limits each queue to one called or in-service ticket.

### How do you compute a wait without reading the entire line into Python?

`waiting_metrics` uses one SQL query with a filtered count of earlier positions and the minimum join time across all waiting tickets. This keeps the oldest arrival visible even after a deferral. Guidance also considers service duration and remaining active work. A pause makes the timing uncertain.

### How do you separate owner, guest and display access?

Supabase authenticates owners. FastAPI verifies tokens and derives identity from verified claims. Owner filtering and transaction-scoped row-level security limit database access. Guest credentials are random, stored in tab session storage and compared through a server-side digest. QueueCast receives a public subset. A token number alone cannot open a ticket.

### Why use polling?

[useSnapshot](../frontend/src/api/useSnapshot.ts) schedules one request at a time, backs off on failures and refreshes when visibility returns. QueueCast polls about every three seconds. The trade-off is delayed updates and more requests as viewers increase. Measure traffic and latency before adding persistent connections.

### What did the performance work establish?

Preloading two existing fonts reduced observed initial layout passes from four to two. Mobile performance reached a median of 95. The largest contentful paint took longer in the follow-up runs, so the improvement was uneven. The earlier score of 98 was a single observation.

### What remains unverified?

Playwright fixtures exercise browser behaviour. Hosted PostgreSQL integration covers transactions with a substituted owner identity. A second real owner and phone QR scans still need pilot checks. Render returned a 502 and a later health request took 16.46 seconds, longer than the client timeout. A cold start is plausible, but the original QueueCast timeout has no confirmed cause.
