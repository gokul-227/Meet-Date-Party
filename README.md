# Meet-Date-Party

Contact: contact@meet-date-party.com. Local integration verified:49 backend/unit checks,10 combined browser journeys, desktop/mobile accessibility scans, clean build/lint/typechecks and dependency audit.

One application for the preserved FollowersOnly creator community and Pairly matchmaking features, with a shared account and an original Facebook-inspired frontend. The Next.js public origin serves the social feed, creator subscriptions/studio/administration and dating screens; the dating domain remains a private Fastify/PostgreSQL service behind same-origin APIs.

## Run the merged application locally

```sh
npm ci
npm run env:init
npm run db:generate
npm run db:local
docker compose --env-file .env -f modules/dating/compose.yaml up -d
npm run db:migrate
npm run dating:migrate
# Optional fictional local accounts and content:
npm run db:seed
npm run dating:seed
npm run dev
```

Open **http://127.0.0.1:3100**. `scripts/run-app.mjs` starts the public app and its private dating service on loopback3089. Both sections use the same social account/session; dating enrollment additionally collects an adult birth date. The original creator database remains on55440 and the existing Pairly database remains on55439. Configure `DATABASE_URL`, `DATING_DATABASE_URL` and `APP_URL` in private `.env`; see [.env.example](.env.example) and [startup/deployment](docs/MERGER_DEPLOYMENT.md). Do not overwrite existing signing secrets, media or database records.

Fictional local social accounts sign in with an email code, like everyone else; locally the code is written to `.local/mail`:

| Email | Role |
|---|---|
| alex@followersonly.test | Subscriber |
| maya@followersonly.test | Creator |
| theo@followersonly.test | Creator |
| luna@followersonly.test | Creator, free subscription |
| kai@followersonly.test | Creator |
| admin@followersonly.test | Administrator |

Development seeds remain idempotent and production-disabled. Existing standalone Pairly accounts can be explicitly linked from dating setup by verifying their credentials; equal emails are never automatically merged. Creator subscriptions and dating Plus/Premium entitlements retain their separate underlying records and provider lifecycles.

## Integration evidence and feature coverage

- [Preservation matrix](docs/MERGER_PRESERVATION_MATRIX.md): retained creator and dating feature/route inventory.
- [Merger verification](docs/MERGER_VERIFICATION.md): executed results and current limitations.
- [Architecture/integration plan](docs/MERGER_PLAN.md).
- [Facebook frontend research](docs/FACEBOOK_UI_RESEARCH.md): read-only UI/UX evidence and independent design decisions.
- [Release and rollback](docs/MERGER_DEPLOYMENT.md): one public app container, two isolated databases and explicit external-service gates.

```sh
npm test
npm run test:dating
npm run typecheck
npm run typecheck:dating
npm run lint
npm run test:e2e
npm run build
npm audit --audit-level=moderate
```

The historical creator and standalone dating reports remain as baselines; only the merger verification report establishes current integrated behavior. No real payment, payout, external mail delivery or public deployment is implied by local test success.

## Sign-in and verification mail

There are no passwords. Local sign-in codes and verification messages are written to `.local/mail` with restricted filesystem permissions. Open the newest corresponding text file locally and use its code or link. Codes and tokens are single-use, expire and are stored hashed in PostgreSQL. Local outbox delivery is intentionally unavailable in production. Set `MAIL_MODE=smtp`, `SMTP_URL` and `MAIL_FROM` for an actual mail transport.

## Billing

Production stays free during launch. Dating, admin, Slack and Stripe setup require a non-production sandbox with PAYMENT_MODE=sandbox and a Stripe test key. The local plan comparison preview uses NEXT_PUBLIC_PLAN_PREVIEW=true. Production ignores both settings.

`PAYMENT_MODE` defaults to off: only the exact value `sandbox` turns on test payments, and only outside production. Unset, empty or any other value (including `live`) keeps every payment path switched off (`paymentMode()` in `modules/dating/src/server/launch.ts`).

All billing is **sandbox only**. Checkout creates a pending transaction. Explicit sandbox confirmation produces an HMAC-signed provider event; only verified provider events grant subscription access and affect financial records. No card entry, charge or real payout occurs. Cancellation preserves access to the paid-through date; sandbox renewal preferences do not create automatic real charges. Refunds are test-mode events. The provider interface deliberately refuses production billing until a real provider and its lifecycle are implemented and approved.

Webhook endpoint: `POST /api/webhooks/payments`, HMAC-SHA256 over the exact JSON request bytes in `x-fo-signature`, using `PAYMENT_WEBHOOK_SECRET`. Events include `id`, `transactionId`, `type` and millisecond `timestamp`; replay IDs and stale timestamps are checked. Signing secrets must stay server-side.

## Storage and video

Local development media lives in ignored `.local/media`, outside `public`. Every retrieval uses `/api/media/:id` and a fresh server authorization check; storage keys are never sent to clients. Public profile assets and public posts are intentional exceptions to subscription gating. Uploads validate actual file signatures, allowed formats, ownership, purpose and size. JPEG/PNG/WebP and MP4/WebM up to 10 MB are supported (profile images: 5 MB). Video playback is native HTML media; processing state is modeled for a future isolated transcoding/scanning worker. Production requires private S3-compatible storage, encryption, restrictive bucket policy and a reviewed processing pipeline. No presigned public URLs are used.

## Commands

```sh
npm run typecheck
npm run lint
npm test
npm run test:e2e
npm run build
npm start
npm run db:stop
```

Browser/API integration tests need the local database and application running. Set `CHROME_EXECUTABLE` to a compatible installed Chromium executable if needed; the configuration otherwise prefers an installed Playwright browser and falls back to system Chrome. Tracing is disabled because the local Chrome157/Playwright combination hung during earlier failed-test trace cleanup. Tests create uniquely named fictional accounts in the local database; do not run them against production. See the Playwright configuration for browser executable and server behavior.

## Documentation

- [REA verification](docs/REA_SETUP_AND_VERIFICATION.md)
- [Reference observations and limitations](docs/REFERENCE_RESEARCH.md)
- [Feature and phase inventory](docs/FEATURE_INVENTORY.md)
- [Original design system](docs/DESIGN_SYSTEM.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Ideas, invites and share cards](docs/GROWTH.md)
- [Deployment requirements](docs/PRODUCTION_REQUIREMENTS.md)
- [Verification results](docs/FINAL_VERIFICATION.md)

## Public repository and local configuration

See [public repository boundaries](docs/SECURITY.md). Fresh local environments get random database and demo credentials from `npm run env:init`. Existing environments are preserved. Set `DATING_DB_PASSWORD` to match the dating database role and URL, and set a separate random `DATING_DEMO_PASSWORD` before local seeding. Rotate existing roles and seeded accounts separately. Changing environment values alone does not reset them.

Dating uses the shared city directory. Standalone installations need a trusted `DATING_CITY_CATALOG` JSON array of city names and public reference points as shown in the module example. The synthetic entries are for local testing only.

Custom feeds require an exact origin in `IMPORT_EXTRA_ORIGINS` on the app and worker. Use comma-separated public HTTPS origins without paths or trailing slashes. Review the destination and configure the final URL directly. Imports refuse redirects.

### Return visits

Members can opt into weekly Home counts in Settings. Analytics shows first-visit cohorts
(Monday UTC) and the share returning the following week. Withdrawal clears the member's
contribution. The local report works without external delivery.

Set POSTHOG_KEY (production Compose also accepts POSTHOG_KEY_MDP) for optional server-side
EU reporting of completed RSVP, going and interested gates. Delivery is best effort.
Verify receipt separately in the EU project before relying on counts.

Product events (sign-up, activation, searches, returns; list in docs/analytics/EVENTS.md) are
stored in this database and shown in Admin → Analytics → Growth. They go to PostHog EU only
when POSTHOG_PRODUCT_EVENTS=on is set as well as the key; ANALYTICS_ID_SALT (a random secret)
adds a one-way person id, otherwise each event gets a random id.

### Report appeals

Settings lists recent decisions on reports you filed. Submit one reason per closed
report. For older cases without a recorded reviewer, use Support. In Moderation queue,
a different moderator can uphold the decision or reopen the report for another review.
Reopening leaves any existing enforcement in place. Pending cases stay out of closed
report cleanup. The decision and reviewer are recorded with the case.

Moderation queue groups open social and legacy reports about the same subject from
at least two distinct reporters in a rolling 24-hour window. Staff see up to 50 groups
and the three latest reasons per group. Counts expire at query time and never trigger
enforcement. Individual reports remain available in the queue.

### Recurring events

Use Manage event → Skip one occurrence to exclude a date in the event time zone.
The event page lists exclusions. Fresh calendar downloads carry local recurrence
times and EXDATE entries. Previously downloaded files do not update automatically.

On My calendar, create a private subscription URL to follow public, non-adult
events marked Going. Only the token hash is stored. Rotation and revocation
invalidate the link. Treat it as a secret and exclude query strings from logs.
Calendar clients choose when to refresh and may retain downloaded copies.

GET /api/plans returns the versioned launch catalogue and effective access without
prices or checkout. Version 1 maps historical dating Premium to Pro. Unknown
references fall back to Free with full launch access. The existing monthly and
yearly preview remains local only.

Event distance pagination uses distance, start time and event ID to resolve ties.
The nearest-candidate window remains capped at 1,000. Only the requested page
loads full event cards. Keep the opaque cursor with the same search filters.
