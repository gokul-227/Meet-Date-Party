# Phase 0: Full audit of Meet-Date-Party and RemoteAIPlatform

Date: 2026-12-04. Read-only inspection. No production system was changed.

## 1. Live state

| Item | Observed |
|---|---|
| https://meet-date-party.com | HTTP 200, a registrar-hosted "Coming soon" page (192.0.79.x). **The application is not deployed.** |
| https://admin.meet-date-party.com | Does not resolve. |
| GitHub the product repository | Private. `main` at `2794998`. Clean tree. GitHub Actions blocked by an account billing gate (recorded in docs/MERGER_VERIFICATION.md). |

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

## 4. Infrastructure reuse

Keep workloads isolated. See private ops notes for the original infrastructure assessment.
