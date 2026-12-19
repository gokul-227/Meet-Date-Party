Configure the private local environment as described in README.md before running these tests.

# Testing

## Commands

```sh
docker compose up -d
npm run db:migrate
npm test
npm run build
npx playwright install chromium
npm run test:e2e
npm audit
```

Use a dedicated local database and synthetic identities. Do not reset unrelated databases or perform engagement actions in the personal Tinder account. Integration tests should create uniquely named users and clean up only their records. Seeded demo content is development-only.

## Required coverage

- Registration age/password validation, email verification, login/logout, reset expiry/reuse and session revocation.
- Profile save/resume/completion, photo decode/size/type/order/ownership and private location.
- Reciprocal preference/distance eligibility, self/duplicate actions, exclusions, concurrent mutual matches and unique conversation creation.
- Only matched/active/unblocked users can read/send messages; idempotent retries, pagination, read/delivery receipts, typing and reconnect.
- Block/report, notification preferences, unmatch, account deletion and suspended-session restrictions.
- Server membership gates and unconfigured billing failure; signed provider sandbox lifecycle must be checked separately with actual credentials.
- Admin role denial, audit records, suspension/restoration and report resolution.
- Browser forms/navigation, responsive layouts, keyboard access, loading/empty/errors and screenshot evidence.

## Evidence status

Initial migration `001_initial.sql` was applied successfully by `npm run db:migrate` during the implementation session. REA target listing/passive inspection and registered doctor checks succeeded; see `RESEARCH/rea-repair.md`.

Final backend agent run: `npm test` returned **22 tests, 22 pass, 0 fail** (latest integrated duration1552 ms). It exercised registration/verification, reciprocal preference filtering, concurrent matching, message authorization/idempotency, actual WebSocket typing/message transport, block/media restrictions, reports/admin audit, notification preferences, reset/refresh/logout, upload concurrency and account deletion.

Billing lifecycle tests use a controlled injected `BillingProvider` returning synthetic subscription data. Signature verification uses actual Stripe `webhooks.constructEvent` with test-generated signed headers. This proves local orchestration, entitlements and replay protections; it does **not** establish actual Stripe checkout/service acceptance. Photo hook tests use a synthetic loopback moderation server and verify production-pending defaults/manual audit, not a real moderation vendor.

A fresh `npm audit --json` after dependency upgrades returned **0 vulnerabilities**. `docker build -t pairly:local .` passed the application build and compiled server/migration JavaScript. Running migration JavaScript in that image was idempotent. A non-root production container returned health `{"status":"ok"}`, `/discover` 200 and a self-hosted font 200 on loopback 3081; the temporary verification container was removed afterward. The lead additionally verified local production SPA fallback, API 404 and CSP headers on port 3080.

Final `npm run test:e2e` run passed **5/5 tests in20.7s**, covering registration/verification/onboarding/photo upload; discovery/mutual match/two-session messaging/report/block; responsive navigation; protected admin search/suspension/restoration. The expanded15-route accessibility test passed with zero axe WCAG A/AA+2.1AA violations; separate landing/discovery scans also passed,17 screens audited. No unexpected console/page/network/HTTP errors remained. Explicit unavailable checkout503 and blocked-resource404 were verified expected states.27 synthetic PNG screenshots are indexed in screenshots/README.md.

CI workflow `.github/workflows/ci.yml` defines PostgreSQL-backed build/unit/integration/audit/Playwright checks and artifact upload. It has not been run on a remote GitHub repository during this local session.

Expanded route scans may set `PAIRLY_TEST_RATE_LIMIT_MAX=1000` in the nonproduction test server to avoid exhausting the global budget across many synthetic navigation requests. Production ignores this override and retains200 requests/minute; authentication remains limited to20/minute. This is a test harness configuration, not a deployed rate-limit relaxation.
