# Pairly

An independently implemented adult matchmaking application. React/TypeScript/Vite talks to a Fastify REST/WebSocket API backed by PostgreSQL. Discovery, likes, mutual matches, conversation history, notifications and moderation persist in the database.

**Status:** local core release candidate, with22/22 backend checks,5/5 browser journeys, a clean dependency audit and a verified non-root production container. Automated axe checks found zero violations across17 screens; external-service release gates remain explicit. See [implementation progress](DOCS/implementation-progress.md) for gate evidence and [known limitations](DOCS/known-limitations.md) for release blockers. No production readiness or successful payment is implied.

## Local startup

```sh
npm ci
docker compose up -d
npm run db:migrate
npm run db:seed
npm run dev
```

Open http://127.0.0.1:5179. The API listens on http://127.0.0.1:3079. The database is exposed only on loopback port 55439. Local Docker database credentials are development defaults, not production secrets. Synthetic local sign-in: `alex@pairly.test` or `admin@pairly.test`, password `PairlyDemo!2026`. These are developer-only credentials printed by the seed command; never seed a production database.

Registration uses real password hashes and server sessions. In local development, email verification/reset links are written to `.data/outbox/`. Open the appropriate link yourself. The outbox is private development data and must remain ignored by Git. A real mail provider is required for deployment.

Configuration is documented in [.env.example](.env.example) and [environment setup](ENVIRONMENT_SETUP.md). Copy `.env.example` to ignored `.env` for optional local configuration; exported environment values take precedence.

```sh
npm run build
npm test
npm run test:e2e
```

Playwright may require `npx playwright install chromium` on a new machine. See [TESTING.md](TESTING.md) for exact evidence and scope.

## Product areas

- Registration, email verification, login/logout, session renewal and password reset.
- Saved onboarding, profile fields, private location, photo upload/order/removal and preferences.
- Backend eligibility feed, like/pass/enhanced interest, unique reciprocal matches and unmatching.
- Received/sent likes, membership gates, match list and conversations.
- Persisted messages, realtime refresh/typing, timestamps, unread counts and receipts.
- Notification center and preferences; block/report and account management.
- Independent subscription/entitlement records with Stripe sandbox checkout and signed webhooks.
- Protected administrator search, reports, suspension/restoration, subscription overview and audit events.

The implementation uses original Pairly branding and synthetic development profiles. Research does not extract Tinder code, credentials or private APIs. Research coverage and unknowns are recorded in [RESEARCH](RESEARCH/).

## Project map

`src/client/` contains screens and shared components. `src/server/` contains API services, security helpers and database access. `migrations/` contains ordered SQL migrations. `scripts/` contains migration, seed and REA tooling. `tests/` contains integration/browser checks. [screenshots/](screenshots/README.md) holds synthetic Pairly screenshots. `.data/` is ignored runtime data.

See [architecture](ARCHITECTURE.md), [database schema](DATABASE_SCHEMA.md), [API documentation](API_DOCUMENTATION.md), [security](SECURITY.md) and [deployment](DEPLOYMENT.md).
