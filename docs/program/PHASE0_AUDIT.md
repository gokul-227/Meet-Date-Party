# Phase 0: Full audit of Meet-Date-Party and RemoteAIPlatform

Date: 2026-12-04. Read-only inspection. No production system was changed.

## 1. Live state

| Item | Observed |
|---|---|
| https://meet-date-party.com | HTTP 200, a registrar-hosted "Coming soon" page (192.0.79.x). **The application is not deployed.** |
| https://admin.meet-date-party.com | Does not resolve. |
| GitHub `gokul-227/Meet-Date-Party` | Private. `main` at `2794998`. Clean tree. GitHub Actions blocked by an account billing gate (recorded in docs/MERGER_VERIFICATION.md). |
| https://remoteaiplatform.com | Live on an Oracle Cloud VM (docker compose, Caddy, Postgres 16, Redis, Celery). Not touched in this program. |

## 2. Meet-Date-Party repository inventory

**Stack.** Next.js 16.4 (App Router), React 19.2, TypeScript 5.9, Prisma 6.19 with PostgreSQL 18, Tailwind 4, zod 4, Vitest and Playwright plus axe. The dating domain is a Fastify 5 service (`modules/dating`) on raw `pg` with SQL migrations and its own database, reached through same-origin `/api/dating/v1/*` and started by `scripts/run-app.mjs` on loopback 3089.

**Shape of the code**
- `src/app/[[...slug]]/page.tsx` handles every page route through one client component, `src/components/experience.tsx` (991 lines), with server-side route guards.
- `src/app/api/[...path]/route.ts` is one 1,202-line dispatcher for all social and creator APIs: CSRF origin check, database rate limit, zod validation, audit log.
- `src/lib/security.ts` covers sessions (hashed tokens in `Session`), roles (SUBSCRIBER, CREATOR, ADMIN) and entitlement checks. `src/lib/storage.ts` handles private media (local or S3) served only through `/api/media/:id`. `src/lib/payments.ts` is a sandbox provider with HMAC webhooks, and production billing is refused.
- `src/components/social-shell.tsx` is the Facebook-style shell (top bar, left navigation, right rail, mobile menu). `src/components/dating/dating-app.tsx` (2,278 lines) is the dating UI.

**Existing functionality to preserve**

| Domain | Features |
|---|---|
| Accounts | Register, login, logout, email verification, recovery and reset, password change, session revocation, suspension, adult age confirmation |
| Social and creator | Creator profiles (cover, avatar, bio, category, price), creator verification review, posts with media (public or subscriber-only), drafts, edit and delete, likes, comments, bookmarks, follows, feed with cursor pagination, creator discovery and search |
| Monetization (sandbox) | Subscriptions with checkout, sandbox confirmation, cancel, renew and refund. Transactions, payment events (HMAC, replay-safe), payouts, earnings and analytics |
| Messaging | 1:1 conversations (`pairKey`), attachments, read state, polling |
| Dating (Fastify) | Profiles and photos, discovery preferences, likes and passes, mutual matches, WebSocket chat with receipts, blocks and reports, moderation actions, verification records, Plus/Premium entitlements (Stripe sandbox), interests, unified identity with the social account |
| Admin | `/admin` pages for users, creators, reports, content and transactions, with audit logs |
| Safety | Reports, moderation, audit log, rate limits, bounded bodies, origin checks, safe DTOs, production safety flag |

**Not present (gaps for this program):** geography (countries, cities, PostGIS), venues, events, ticketing and RSVP, organizers, a data aggregation engine, data source admin, Go Out Together, communities and groups, stories, short-video feed, reactions beyond a single like, sharing, membership tiers, pay-per-view, tips, group or event chat, global search across entities, recommendations, a separate admin host, a scheduler or worker, and staging or production infrastructure.

## 3. Baseline tests (2026-12-04)

| Check | Result |
|---|---|
| `npm test` (Vitest) | **18/18 passed** |
| Creator database 127.0.0.1:55440 | Accepting connections (Postgres 18.4) |
| Dating database 127.0.0.1:55439 | **Not running.** Docker Desktop was stopped and has been started for the dating checks. |
| Dating tests, e2e, build | Run after schema changes; see IMPLEMENTATION_STATUS.md |

## 4. RemoteAIPlatform infrastructure reuse assessment

RemoteAIPlatform (RAP) is a Python/FastAPI and Next.js monorepo, and Meet-Date-Party (MDP) is TypeScript end to end. We reuse **patterns and operations**, not code. Forcing a Python migration would break rule 11.2 ("never force unnecessary technology migrations").

| Area | RAP today | Decision for MDP |
|---|---|---|
| Hosting | Oracle Cloud VM (Frankfurt), docker compose project `rap-prod`, internal and edge networks | **Reuse the pattern.** A separate compose project `mdp-prod` with its own internal network, volumes and DB container. It may share the VM after owner approval, but it never shares RAP's network, database or volumes. |
| Edge and TLS | Cloudflare proxied DNS, then Caddy with its own certificate, HSTS and compression | **Reuse.** A Caddy site block per MDP host (`meet-date-party.com`, `admin.meet-date-party.com`). DNS changes are an approval gate. |
| Database | Postgres 16 container, data checksums, extensions via an init SQL file, never published | **Reuse.** Use a PostGIS image (`postgis/postgis:18`) with an init SQL for `postgis` and `pg_trgm`. MDP databases are isolated from RAP's. |
| Secrets | Infisical project syncs to the runtime `.env`. No secrets in git. | **Reuse.** A separate Infisical project or folder for MDP. `.env.example` lists names only. |
| Background jobs | Celery worker plus beat, with a Postgres advisory lock so only one scheduler runs | **Reuse the principle without Celery.** A TypeScript worker (`scripts/worker.ts`) polls due `DataSource` rows and takes a Postgres advisory lock per source. No Redis is needed at this scale. |
| Aggregation | Job importers: fetch, normalize, deduplicate, upsert, plus per-source stats and admin | **Reuse the principle.** Connector interface plus `ImportJob`, `SourceRecord` and `DuplicateCandidate`. See docs/data-sources/AGGREGATION_REUSE_FROM_RAP.md. |
| Admin | Separate static staff console at admin.remoteaiplatform.com. Server-side `ADMIN` checks in the API. | **Adapt.** Same Next.js app with host-based routing (`admin.*` maps to `/admin/*`). The admin surface is never linked from the public UI. All checks stay server-side (ADR-006). |
| Backups | systemd timer `rap-backup` with pg_dump, object copy, offsite copy and a restore script | **Reuse the scripts' pattern.** `ops/backup/mdp-backup.sh` covers both MDP databases plus media, with a restore runbook. |
| Monitoring | UptimeRobot free tier, Slack alerts, health endpoints, liveness monitor | **Reuse.** `/api/health/live` and `/api/health/ready`, plus UptimeRobot monitors once deployed. |
| CI/CD | GitHub Actions (currently out of minutes or blocked) and `manual-deploy.sh` | **Reuse.** CI workflow (already in `.github/workflows/ci.yml`) and `ops/deploy/manual-deploy.sh` for MDP. |
| Auth | Supabase Auth or WorkOS (external IdP) | **Keep MDP's own session auth.** It is proven, tested and shared with dating. Replacing it is not justified (rule 11.2). |
| Logging | Docker json-file rotation (20 MB × 5) | **Reuse** the identical logging options. |

Never: copy RAP customer data, reuse RAP secrets, join RAP's database or networks, or change RAP's deployment.
