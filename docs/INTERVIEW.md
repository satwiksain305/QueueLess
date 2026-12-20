# QueueLess technical interview guide

1. **What ships?** A React website with a business workspace, accountless ticket pages and a public QueueCast display. FastAPI owns queue rules and PostgreSQL owns persistent state.
2. **What prevents duplicate tokens?** A transaction locks the queue row, allocates the next token and writes the ticket and event. A unique database constraint is the final guard.
3. **What does idempotency do?** The client reuses a key when retrying an uncertain command. The server returns the stored result and rejects a different payload using the same key.
4. **How is access scoped?** FastAPI verifies the Supabase owner token, selects queues through that owner and sets transaction-local RLS context. Anonymous guests present a random ticket credential. A display number is never an access credential.
5. **How does FlexTurn preserve fairness?** One request per eligible ticket. Approval assigns a position behind all current waiters, leaving its token unchanged.
6. **Why polling?** Short HTTP requests support a small deployment. The browser varies its interval, pauses hidden tabs and retries with backoff. Updates are eventually visible within the next successful poll.
7. **What has been verified?** Local unit and browser contracts, static production builds and migration rendering. The hosted integration procedure verifies what local fixtures cannot, including Supabase Auth, RLS and database concurrency.
