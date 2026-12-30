# QueueLess portfolio kit

## Résumé bullets

- Built and deployed a virtual queue MVP with React, TypeScript, FastAPI and Supabase PostgreSQL, supporting account-free tickets, business dashboards and public token displays.
- Implemented FIFO ordering, transactional token allocation and safe retries using PostgreSQL row locks, unique constraints and idempotency keys. Verified concurrent joins in hosted integration tests.
- Optimised font loading and responsive layouts across seven viewport widths, achieving a median mobile Lighthouse performance score of 95 and accessibility scores of 100 across three staging runs.

## 60-second demonstration

Start the [local showcase](DEVELOPMENT.md#run-the-local-showcase) before presenting. Arrange the two tickets, owner controls and display side by side. Use the sample sessions only. For a quick self-guided alternative, share the [public simulation](https://queueless-staging.vercel.app/demo).

| Time | Show | Say |
| --- | --- | --- |
| 0–10 s | Owner queue and QR | “Standing in line ties customers to one place. With QueueLess, they open a link or scan a code to join from a phone without an account. These windows use sample data.” |
| 10–22 s | Second ticket | “This customer can see who’s ahead, the estimated wait and when to return. Smart Arrival suggests a window, and Queue Pulse describes how the line is moving.” |
| 22–36 s | First ticket, then owner | “The first customer needs more time. I’ll request a later turn and approve it as the owner. Their number stays the same, but they move behind everyone waiting.” |
| 36–49 s | Call next and show QueueCast | “Watch the second ticket move up. The public display shows the token without revealing private ticket access. It refreshes every few seconds.” |
| 49–60 s | Start and complete service | “In the deployed app, FastAPI checks permissions and PostgreSQL keeps each queue in order. Even if two customers join together, each gets a distinct number.” |

## Screenshot checklist

Captured locally with sample data. For future captures, exclude browser chrome, account details, private URLs and credentials. Check the image before publishing.

- [x] [Landing](screenshots/landing.jpg) — headline, navigation and interactive demo.
- [x] [Business dashboard](screenshots/dashboard.jpg) — open queue, statistics and management shortcut.
- [x] [Customer ticket](screenshots/ticket.jpg) — phone layout, position, estimate, Smart Arrival and Queue Pulse.
- [x] [QueueCast](screenshots/queuecast.jpg) — idle state and upcoming public tokens.
- [x] [Analytics](screenshots/analytics.jpg) — date range, waiting time, service duration and completion rate. Values are simulated.
