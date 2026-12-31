# Deploy QueueLess to a private test environment

Deploy only after the maintainer authorizes the target projects. Use separate Supabase test and production projects. Keep public signup closed or otherwise scoped to the agreed pilot audience until enrolment, email delivery and recovery have been verified.

## 1. Supabase

1. In an approved test project, obtain the project URL and publishable key from the dashboard. Use asymmetric Auth signing keys and enable email confirmation. Set the Site URL to your exact Vercel HTTPS origin and the Auth redirect URL to that origin plus /login. Explicitly add any local development callback you need. Avoid wildcard production redirects.
2. Keep the queueless schema out of Data API exposed schemas and disable Data API if unused. Create the restricted runtime role before applying the migrations. Use separate runtime and migration credentials. [Runtime role setup](DEVELOPMENT.md#connect-a-development-supabase-project)
3. Download the project database CA. Use direct PostgreSQL where IPv6 is reachable or the session pooler on port 5432 for IPv4. The app uses up to two connections per process. Account for migration connections and other workloads before raising the number of workers. [Supabase pool limits](https://supabase.com/docs/guides/database/connecting-to-postgres/pooling-and-limits)
4. In a local backend .env, set QUEUELESS_MIGRATION_DATABASE_URL and QUEUELESS_DATABASE_SSLROOTCERT for the approved test project. Confirm the destination and recovery options. From the repository root:

       Set-Location backend
       .\.venv\Scripts\python.exe -m alembic current
       .\.venv\Scripts\python.exe -m alembic upgrade head
       .\.venv\Scripts\python.exe -m alembic current

   Keep migration credentials out of the deployed API. Check revision 20261220_0003 after upgrade. Never use downgrade as a routine rollback. Confirm a backup or recovery path before changing a hosted database.

## 2. Render API

For Phase 8C, the selected development project already has revision `20261220_0003`. Use the existing runtime role and preserve QueueLess Cafe. The verified local CA file is `backend/certs/prod-ca-2021.crt`. Upload its contents as the Render secret file `supabase-root-ca.crt` to match the path in the blueprint.

Use the root render.yaml as a starting point for a Python web service. Review plan and environment before creating the service. Deploy one Uvicorn worker on the host-provided port. Upload the database CA as a Render secret file named supabase-root-ca.crt. Configure the following settings:

| Variable | Value |
| --- | --- |
| QUEUELESS_SUPABASE_URL | Exact Supabase HTTPS origin |
| QUEUELESS_SUPABASE_PUBLISHABLE_KEY | Supabase publishable key |
| QUEUELESS_DATABASE_URL | Restricted runtime PostgreSQL connection URI |
| QUEUELESS_DATABASE_SSLROOTCERT | /etc/secrets/supabase-root-ca.crt |
| QUEUELESS_CORS_ORIGINS | Exact Vercel HTTPS origin, plus explicitly approved origins if needed |

With an asymmetric signing key, leave QUEUELESS_SUPABASE_JWT_SECRET unset. Confirm /api/health returns HTTP 200. This checks process liveness only. Use sign-in and a queue read to verify Auth, database access and migrations. API access logging is disabled in the blueprint. Review platform logs and avoid logging query strings, bearer headers or response bodies. Check whether the proxy preserves a trustworthy client IP for abuse limits. Never trust arbitrary forwarded headers from the public.

## 3. Vercel frontend

Set the project root to frontend and use the Vite preset, npm ci, npm run build and output directory dist. Set these public build-time values and redeploy when they change:

| Variable | Value |
| --- | --- |
| VITE_SUPABASE_URL | Exact Supabase HTTPS origin |
| VITE_SUPABASE_PUBLISHABLE_KEY | Supabase publishable key |
| VITE_QUEUELESS_API_ORIGIN | Exact Render HTTPS origin without a trailing slash |

The app calls Render directly over HTTPS in production. Vite proxies /api locally. The Vercel JSON serves the SPA for deep links and adds browser security headers. For custom API or Supabase domains, update connect-src and the relevant allowlists. Reload /app, /q/<code> and /cast/<code> directly and verify Auth redirects, API CORS, CSP and JSON payloads. Scan a queue QR from a separate phone on the deployed address.

## Staging and rollback

The staging project is `queueless-staging` on Vercel. The Phase 8C source commit was `ec88556`. The Vercel project expects `frontend` as its root. Preserve that prefix when uploading files directly so that the deployment contains `frontend/vercel.json` and `frontend/package.json`.

| Service | HTTPS origin | Verification |
| --- | --- | --- |
| Vercel | https://queueless-staging.vercel.app | Deployment `dpl_5dy3anc5nYPhK53GkDkHoZ8NjX8P` served the SPA and security headers. An anonymous dashboard visit redirected to login. |
| Render | https://queueless-api-gld2.onrender.com | Health, public café and QueueCast returned 200 after runtime credential rotation. CORS allowed the staging origin and rejected an unrelated origin. Anonymous owner access returned 401. |

An isolated Chromium customer joined QueueLess Cafe on staging. QueueCast showed the new token, the ticket survived a reload and two successive polling intervals measured 4.83 and 4.87 seconds. Cancelling that test ticket returned QueueCast to idle. No browser errors were observed in this flow.

The owner confirmed sign-in and the queue management screen on staging, including open intake, zero waiting tickets and the QR image. The separate email confirmation callback at `https://queueless-staging.vercel.app/login`, second real owner check and physical QR scan remain pilot checks.

Phase 9A deployed `1358b2e` as `dpl_AWBX7J9UacQbBKjWtpRDwXeUW4ym`. The rollback branch `codex/phase-9a-baseline` points to `7ff978e`, which includes the Phase 8C deployment record. The previous Vercel deployment is `dpl_5dy3anc5nYPhK53GkDkHoZ8NjX8P`. The backend and database schema stayed unchanged.

The production build, formatting, 11 Vitest tests and 12 Playwright tests passed. The released site passed the public demo, login redirect, QueueCast and customer ticket checks. The first QueueCast check timed out. A retry succeeded after the API responded. A single test ticket polled, survived a dark-mode reload and was cancelled. The café remained open with no waiting customers. The updated signed-in dashboard was checked with the local browser fixture.

Mobile Lighthouse 12.8.2 measured 98 performance and 100 accessibility on the earlier staging landing page. The new release scored 92, 87 and 87 for performance and 100 for accessibility on all three runs. Largest contentful paint remained around 1.4 seconds. Total blocking time rose from 112 ms to 333–506 ms. Investigate layout work before the pilot.

For a failed preview, return to the last verified preview URL. For an assigned Vercel domain, use the previous working deployment from the project's Deployments tab. In Render, select **Rollback** for a known-good deploy in the service's Events tab. On the first deployment there is no earlier release to restore. Suspend the failing service until a corrected build is available. Recheck CORS, Auth redirects, health and a queue read after recovery. Preserve the existing database and migration history.

### Phase 9A.1 · Staging verification

Vercel served `3219821` as `dpl_7f45ohdRCusuf16x9YTfbZKnMpQU` on queueless-staging.vercel.app. For rollback restore `dpl_AWBX7J9UacQbBKjWtpRDwXeUW4ym` on that project. No backend or schema change.

Mobile Lighthouse 12.8.2 on the staging landing page, same headless Chromium settings, times in milliseconds.

| Run | Performance | Accessibility | Largest contentful paint | Total blocking time | Style and layout |
| --- | ---: | ---: | ---: | ---: | ---: |
| Before fixes | 83 | 100 | 1432 | 655 | 1807 |
| Released 1 | 94 | 100 | 2268 | 187 | 610 |
| Released 2 | 99 | 100 | 1680 | 111 | 381 |
| Released 3 | 95 | 100 | 1800 | 222 | 610 |
| Released median | 95 | 100 | 1800 | 187 | 610 |

Preloading both existing fonts reduced initial layout passes from four to two in a Chromium comparison. Blocking fell while the largest paint took longer. The original 98 was a single run. Timing variation prevents attributing the entire earlier drop to one code change.

Build, formatting, 11 Vitest and 13 Playwright tests passed. Staging passed demo joining, anonymous login redirect and seven landing widths from 320 to 1920 pixels without horizontal overflow. The owner confirmed signed-in dashboard and controls. QueueLess Cafe QueueCast returned HTTP 200 twice after release (1415 and 1262 ms), with no page errors.

During an earlier login outage, Render health returned 502, then 200 after 16.46 seconds, then 200 after 0.45 seconds. This exceeds the 12-second client timeout on a slow start and is consistent with a service waking up. The original QueueCast timeout remains unattributed. QueueCast already backs off and retries. Successful authentication now uses the workspace retry screen if the profile request fails. Physical QR scanning and a second real owner's isolation check remain open for the pilot.

## Capacity and costs

Render's free service can sleep after 15 idle minutes. Cold starts can delay the first API request. The blueprint uses free compute for staging, and an always-on service can cost money. Review its plan before a time-sensitive pilot. Vercel commercial use is subject to its plan terms. Supabase projects have connection and usage limits. An email provider, custom domain, backups or increased hosting limits can add costs. Confirm current allowances before approving resources.

- [Render free service limitations](https://render.com/docs/free)
- [Render pricing](https://render.com/pricing)
- [Vercel pricing](https://vercel.com/pricing)
- [Supabase pricing](https://supabase.com/pricing)
