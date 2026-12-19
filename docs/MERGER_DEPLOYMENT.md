# Meet-Date-Party startup and release

## Existing local integration

The current workstation preserves both existing databases. Creator/social PostgreSQL is the existing project-local18 cluster on loopback55440; dating PostgreSQL is the existing dedicated Pairly Docker database on loopback55439. Do not reset, recreate or replace either volume/cluster to resolve a frontend problem.

From the repository root:

```sh
npm ci
npm run db:generate
LOCAL_DB_PORT=55440 npm run db:local
npm run db:migrate
npm run dating:migrate
npm run dev
```

The single browser URL is `http://127.0.0.1:3100`. The Next.js process proxies `/api/dating/v1/*` to its private loopback3089 service. Both services are supervised by `scripts/run-app.mjs`. The dating module has no separate browser origin or login.

Required local environment:

```dotenv
DATABASE_URL=postgresql://followersonly@127.0.0.1:55440/followersonly?schema=public
DATING_DATABASE_URL=postgres://pairly:REPLACE_WITH_RANDOM_HEX@127.0.0.1:55439/pairly
APP_URL=http://127.0.0.1:3100
DATING_PORT=3089
PAYMENT_MODE=sandbox
MAIL_MODE=local
MEDIA_DRIVER=local
```

Keep the existing random `PAYMENT_WEBHOOK_SECRET`; never replace it with a documentation example. Existing `.env` backups and local data remain ignored by Git. The launcher sets `UNIFIED_DATABASE_URL` internally from social `DATABASE_URL`; do not point the dating module's main `DATABASE_URL` at creator tables.

Local fictional social accounts use `FollowersOnly!2026` with `alex@followersonly.test`, creator`maya@followersonly.test`, or administrator`admin@followersonly.test`. Signup uses shared creator/social identity. Dating setup requests an actual adult birth date, then saves a distinct dating profile. An existing standalone Pairly account may be linked only by explicitly verifying its credentials; an equal email is not sufficient.

To run independent preservation checks:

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

## Production artifact

`Dockerfile` packages one public Next.js process and its private dating service. Only3100 is exposed. The process supervisor currently runs dating TypeScript with retained `tsx`; Prisma migration tooling is deliberately retained in the image. Runtime is an unprivileged Node user. Database sessions, mail, uploads and secrets are not copied from the workstation.

```sh
docker build -t meet-date-party:local .
```

`compose.yaml` describes a **fresh staging environment**, with two isolated PostgreSQL data volumes and separate media volumes. It is not an in-place upgrade/migration of the two existing local databases. Set URL-safe random database passwords and an independent random webhook signing secret outside Git. Configure the canonical HTTPS origin, SMTP, private S3 storage and moderation provider before accepting real users. An HTTPS edge proxy must forward WebSocket upgrades to the application; secure production cookies will not authenticate ordinary HTTP browsers.

```sh
# After supplying the required environment in a private shell or untracked env file:
docker compose up -d --build
```

The app executes creator migrations before startup; the supervisor then executes additive dating migrations before starting its two processes. Never run the development seeds in production. Back up both databases and media before any staging data import, and verify a restore independently.

Production safeguards remain deliberate: creator publish/monetization requires approved verification and safety operations; dating uploads default to pending moderation; real payments/payouts are not claimed. The creator system retains its independent sandbox subscription lifecycle, while dating Plus/Premium uses verified Stripe sandbox events. Their financial records and entitlements must not be conflated.

## Rollback and operation

Retain the prior image and encrypted backups of both data domains. Prefer compatible application rollback or a forward fix; migrations are not a license to drop data. Monitor the single public endpoint plus both domain services. Horizontal scaling requires shared WebSocket fan-out and operational rate limiting. Record actual container/public-origin verification in `MERGER_VERIFICATION.md` before claiming a deployed release.
