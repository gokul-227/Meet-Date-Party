# Environment setup

## Requirements

- Node.js compatible with installed packages. The application build was checked under host Node 26.5.0; REA runs separately under project-local Node 24.22.3. Recheck package engine requirements before changing runtimes.
- npm and Git; Docker Compose for the isolated PostgreSQL 17 service.
- Playwright Chromium for E2E tests; PostgreSQL client is optional.
- No Redis service is required for the current single-process realtime implementation.

Run commands from the `match-making/` directory. `npm ci` installs the exact lockfile. `docker compose up -d` creates a dedicated database volume without modifying unrelated services. `npm run db:migrate` takes a PostgreSQL advisory lock and records each applied migration. Running it again is safe. Do not use `docker compose down -v` against data that must be preserved.

## Variables

| Variable | Default / meaning |
|---|---|
| `DATABASE_URL` | `postgres://pairly:REPLACE_WITH_RANDOM_HEX@127.0.0.1:55439/pairly`; replace for deployment |
| `APP_ORIGIN` | `http://127.0.0.1:5179`; exact allowed browser origin |
| `PORT` | `3079`; API port |
| `HOST` | `127.0.0.1` locally; container sets `0.0.0.0` |
| `NODE_ENV` | development unless set; production enables secure cookies and static serving |
| `SMTP_URL` | SMTP transport URL; required for deployed email delivery |
| `MAIL_FROM` | Sender address; defaults to Pairly local address |
| `MAIL_MODE` | Reserved example value; absence of SMTP in nonproduction writes to private outbox |
| `STRIPE_SECRET_KEY` | Sandbox `sk_test_` key; live keys are rejected |
| `STRIPE_WEBHOOK_SECRET` | Signature verification secret for sandbox events |
| `STRIPE_PLUS_PRICE` | Sandbox recurring price ID for Plus |
| `STRIPE_PREMIUM_PRICE` | Sandbox recurring price ID for Premium |
| `PHOTO_MODERATION_URL` | Optional service accepting POST image/webp, returning JSON status approved/pending/rejected; HTTPS required in production |
| `PHOTO_MODERATION_TOKEN` | Optional Bearer token for the moderation service |
| `PAIRLY_TEST_RATE_LIMIT_MAX` | Nonproduction test-only global IP request budget override; production ignores it and retains200/min. Auth remains20/min |

The optional local `.env` file is loaded before service modules; exported environment values take precedence. Copy `.env.example` to `.env` for local changes, and use a secret manager/process environment in deployment. Never commit `.env`, outbox files, media or provider credentials.

## REA

The active registered installation is REA 6.8.0. Its working browser connection uses Chrome's existing browser WebSocket endpoint, not the failing `/json/version` HTTP route. [REA repair evidence](RESEARCH/rea-repair.md) records the successful MCP calls. `scripts/rea` uses the ignored project-local Node 24.22.3 runtime installed during this session and the existing user-specific REA path. This helper is machine-specific; on another machine install REA from its official instructions and update your local launcher. Do not copy browser debugging endpoints into shared documentation.

No agent configuration was rewritten, no personal browser profile was created, and no account engagement was performed during research.
