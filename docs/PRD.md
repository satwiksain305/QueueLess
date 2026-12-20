# Product requirements

QueueLess lets a business run a physical line through the web and gives customers enough information to decide when to arrive. The initial market is India. The MVP serves general-purpose businesses and uses English, `en-IN` formatting and an `Asia/Kolkata` default time zone. A business can choose its time zone during onboarding or in settings.

## Roles and scope

| Role | Goal | Access |
| --- | --- | --- |
| Visitor | Understand the product and try a queue | Landing, local simulation, legal pages, login and registration |
| Business owner | Set up and run queues | One business per owner account. Multiple queues per business, each with one service counter. |
| Customer | Join, follow and manage a turn | The public joining page and tickets issued to their current browser |
| Display viewer | See which token should approach or is being served | Public QueueCast link and token-only data |

MVP scope includes all journeys in [Design](DESIGN.md), basic analytics and browser-page turn alerts. Future scope includes staff roles, multi-counter routing, scheduled appointments, offline operation, account or cross-device ticket recovery, SMS and background push, native apps, billing and multilingual UI.

## Functional requirements and acceptance criteria

| Priority | Requirement | Acceptance criteria |
| --- | --- | --- |
| P0 | Owner registration, login and onboarding | An owner can register, confirm email, sign in and sign out through the official Supabase JavaScript client. Access and refresh tokens remain in memory and refresh while the tab is open; a full reload requires sign-in again. A verified owner can create a named business with a time zone. Direct URLs and API calls cannot access another owner's business. |
| P0 | Queue setup and controls | Owners can list and create queues, edit queue settings, and open, pause, resume or close intake. Each queue has a shareable link and QR. Closing with active tickets returns a clear conflict. |
| P0 | Zero Install | A customer scans or follows the queue link and joins without a name, phone number or account. Repeated submits and simultaneous tabs in the same browser session yield a single active ticket per queue. Reload restores access in that browser. |
| P0 | Ticket operations | The owner can call the earliest eligible waiting ticket, start service, complete it or mark a called ticket missed. A customer can cancel while waiting or called. The queue has at most one called or in-service ticket. Every successful transition appears on a refreshed view and invalid transitions leave state unchanged. |
| P0 | Queue Pulse and turn alert | A live ticket shows token, people ahead while waiting, queue pace and connection state. The next successful poll that sees a called ticket triggers a visible alert and assistive announcement. The active ticket view targets a five-second poll interval plus response time. After connectivity returns or the tab becomes visible, the page shows the current stage and announces a turn if it is still called. |
| P1 | Smart Arrival | Waiting customers see a range or a clear unavailable state. The range shifts with progress. A near turn says to head over now. Estimates identify their update time and remain guidance. |
| P1 | FlexTurn | If enabled, a waiting customer can submit one request per ticket. The owner can approve or decline while it is waiting. Approval moves that ticket to the back without a new token and shows the revised position. Requests stay visible with their outcome. |
| P1 | QueueCast | A public link opens a display view with queue name, the called or in-service token and service stage. A shared screen shows an idle or closed state when applicable and a visible stale-data notice during a connection loss. |
| P1 | Landing and simulation | Visitors can join a clearly labelled demo, advance it to a call, and reset it. The demo starts over on reload and writes no business or customer records. The MVP public site links to login, registration, privacy and terms when those routes ship. |
| P1 | Dashboard and analytics | A bento dashboard shows queue status, active counts and links to management. Analytics filter by queue and local date and handle empty samples. Settings manage business name and time zone. |
| P1 | Privacy and terms | Both pages are public and keyboard accessible. Production content reflects actual data collection, browser storage, retention and the support contact approved for launch. |

P0 is the operating core. P1 is required for the full MVP and follows the core in implementation order.

## Operating policies

- Queues start `closed`. `open` accepts joins and serves tickets. `paused` stops new joins while allowing staff to finish and call existing tickets. A queue can close only when it has no active tickets. Reopening continues token numbering. Owners explicitly manage hours and missed turns.
- The line uses first in, first out by service position. A waiting customer's `people_ahead` counts waiting tickets with a lower position plus the called or in-service ticket, when present. A token is the customer's display number. Its value stays fixed even after FlexTurn changes the service position.
- FlexTurn gives the owner control over deferral. A pending request keeps the ticket eligible to be called. Calling or cancelling it voids a pending request. Disabling requests blocks new submissions and leaves existing pending requests available for a decision. Approval places the ticket behind everyone waiting at the time of approval. When nobody else is waiting, the customer may still be next, and the UI explains this before submission. The feature provides no reserved return time.
- Customers see terminal outcomes for `completed`, `cancelled` and `missed` while their browser access is valid. Missed or cancelled customers may join again if intake is open and get a fresh token. Owners and customers receive clear feedback if a competing action already changed the ticket.
- Owners share the public join URL for QR intake and a separate QueueCast URL for displays. QueueCast shows the current token and up to five upcoming display tokens. The customer should keep the ticket page open for its turn alert. Clearing tab session storage, closing the tab, using a different browser or letting browser access expire can break access to the existing ticket.

## First estimate and delay policy

Use the median service duration of up to the latest 10 completed services in the previous seven days, once at least three samples exist. Use the queue's configured default duration until then. Compute a waiting ticket's projected turn as `server time + waiting tickets ahead × service duration + remaining active time`. Use one service duration for a called ticket. For an in-service ticket use `max(0, service duration − elapsed time)`. With no tickets ahead the projected turn is immediate. Refresh projections on queue changes and successful snapshot refreshes. Display instructions for already-called tickets instead of an estimate.

For a projected wait above `early arrival buffer + 5 minutes`, recommend a range ending at projected turn minus the buffer. Start the range five minutes earlier, bounded by the current time. Within that threshold, show **Head over now**. Suggested defaults are a five-minute service duration and a five-minute early buffer. Queue Pulse shows **Taking longer than usual** when the active service stage has lasted at least twice the estimated duration or someone is waiting and no ticket has been called within twice that duration after the current wait began. For the idle test, measure from the later of the oldest waiting ticket's join time and the most recent time the slot became free, where available. Suppress the timed recommendation while this delay condition is true and show that the queue is moving slowly. Connection loss is a separate state and suppresses time guidance until refresh.

Analytics uses ticket join time for its date range. For each selected period show tickets issued, counts by current status and average time from joining to first call among tickets called. Label that average clearly. Include zero counts and show an empty value for an average with zero samples.

## Assumptions and decisions required for launch

- Confirm how eligible businesses open production owner accounts through Supabase Auth. Day 2 can exercise verified registration and login against the hosted development project. Before public launch, choose open or controlled enrolment, approve the provider-managed recovery process, and verify email delivery and callback URLs.
- Confirm hosting, service capacity, monitoring ownership, pilot scope, and the support process for lost tickets and missed turns. Missed turns are set manually. An owner can recall a missed ticket to the back of the queue. Closing requires an empty queue, and a display token cannot recover a ticket.
- Approve privacy and terms content for the launch market, including collection, retention, deletion requests and a contact. The database lists initial retention proposals. Actual production deletion and backup procedures are a release gate.
- Check starting wait and early-arrival defaults against pilot workflows. There are no measured product outcomes at Phase 0.
