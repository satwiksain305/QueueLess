# QueueLess security

## Scope and trust boundaries

QueueLess handles owner identities, business settings, queue operations and temporary anonymous browser access to tickets. Threats include a signed-in owner attempting cross-business access, a guest attempting to access another ticket, leaked bearer credentials, abusive intake, stale queue state, and misconfigured hosting or database roles.

| Boundary | Current controls |
| --- | --- |
| Owner identity | FastAPI pins the Supabase issuer, validates the signature using an algorithm allowlist, and checks audience, expiry, authenticated role, user ID and session ID. Anonymous Auth users are rejected. HS256 requires explicit backend configuration. JWKS cache lifetime is bounded and provider outages fail closed. |
| Owner authorisation | Business queries use the verified owner ID. Queue and ticket operations resolve through the owning business or queue. RLS scopes the application database role to verified transaction context. |
| Guests | Random bearer credentials, digests in PostgreSQL, expiration, explicit ticket binding and opaque ticket IDs. Only the public intake URL enters the QR. Public projections expose queue metadata and display tokens without customer IDs or ticket credentials. |
| Database | Private application schema, RLS, separate runtime and migration users, TLS hostname and certificate verification, parameterised queries. The runtime role cannot delete application records after migration 0003. Audit events remain append-only for the runtime role. |
| Queue integrity | Queue row locks serialize mutations. Database constraints enforce one service slot, unique tokens and positions. Idempotency receipts preserve accepted commands. Approved FlexTurn moves the ticket to the tail and retains its original token. |
| Browser | Production HTTPS, exact CORS origins, Content Security Policy, framing protection and no-referrer policy. React escapes displayed text. The API uses explicit bearer headers and omits ambient cookies, so ordinary cross-site form submissions lack private authority. |
| Availability | The API caps declared request sizes, uses bounded per-address counters, limits active tickets to 200 per queue and uses bounded database connections. It emits generic storage and validation errors. In production, Uvicorn access logs are off and application storage warnings contain no request values. |

## Remaining limits and release gates

- The provider user lookup checks that Supabase accepts the access token. It does not guarantee immediate invalidation after logout. Adopt a short access-token lifetime and test expiry, refresh and key rotation in the dedicated project. If immediate invalidation is required, implement and verify a server-side session existence check. [Supabase session lifecycle](https://supabase.com/docs/guides/auth/sessions)
- Owner credentials live in browser memory. Guest bearer credentials live in tab session storage and can be read by scripts on the same origin. An XSS vulnerability or compromised dependency could steal either. Keep the CSP restrictive and do not add unreviewed scripts.
- Rate limits are local to an API process and rely on the client IP resolved by the hosting stack. Shared addresses may hit a common cap. Verify proxy handling before pilot, add ingress limits for distributed abuse, and set an upstream body limit for chunked requests. Client-side controls and CORS do not stop non-browser abuse of public endpoints.
- Verify runtime grants, database role attributes, RLS policies and cross-tenant behaviour on a dedicated PostgreSQL project. The backend runtime credential can set transaction context and is highly privileged relative to app data. Public context policies support backend projections and are not designed for browser PostgREST access. Keep the Data API disabled if unused.
- Test email confirmation, recovery procedure, owner access boundaries, concurrency, stale tickets, and retry behaviour with real hosted services before accepting real users. Confirm retention and cleanup for expired sessions, idempotency receipts and history.
- Advisory scans are point-in-time checks and do not establish security. Review changes and provider configuration before each release. No production infrastructure or hosted database was changed during Phase 7.

Report suspected issues privately to the QueueLess maintainer through the repository owner's established private contact. Share a symptom and approximate time. Omit access tokens, passwords, database URIs and real customer information.
