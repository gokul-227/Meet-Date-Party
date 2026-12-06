# Product architecture audit (Phase 0)

Written 2026-12-06 from the source tree, following spec sections 4.1, 4.2 and 4.6. This document adds to the existing docs and links to them where they already cover a topic: `docs/ARCHITECTURE.md`, `ARCHITECTURE_DECISIONS.md`, `MASTER_PLAN.md`, `modules/dating/ARCHITECTURE.md`, `modules/dating/API_DOCUMENTATION.md`, `modules/dating/DATABASE_SCHEMA.md` and `docs/ops/*`. Baseline check results are in `docs/implementation/BASELINE.md`.

## 1. Stack
- **Main app:** Next.js 16.4.6 (App Router; `src/proxy.ts` replaces middleware), React 19.2, TypeScript 5.9, Tailwind 4 plus many hand-written CSS files in `src/app/*.css`, and zod 4 (`package.json`).
- **Data:** Prisma 6.19 on PostgreSQL with PostGIS and pg_trgm (`prisma/schema.prisma:9`, `Unsupported("geography")` at lines 516 and 630). The schema has 67 models, 14 enums and 16 migrations.
- **Dating module:** Fastify 5 with `pg` and raw SQL (`modules/dating/src/server/*`), plus a Vite React SPA (`modules/dating/src/client/main.tsx`). Its database is separate: `DATING_DATABASE_URL`, with 3 SQL migrations in `modules/dating/migrations`.
- **Other libraries:** Stripe 20 (dating only), Sentry (`@sentry/nextjs`), nodemailer, WorkOS (`src/lib/workos.ts`, magic-auth), OAuth (`src/lib/oauth.ts`), S3 client (`src/lib/storage.ts`) and sharp.
- **Background work:** Redis is reached through a hand-rolled RESP client (`src/lib/jobs/queue.ts`). Workers are `scripts/worker.ts` and `scripts/job-worker.ts`.
- **Tests:** vitest (40 files in `tests/`), Playwright e2e (`tests/e2e`) and the dating module's own tests.

## 2. App architecture
- There is one Node process tree. `scripts/run-app.mjs` starts Next, waits for it to answer, then spawns the dating Fastify service on `DATING_PORT` (default 3089). The service runs its migration first and then starts via tsx.
- Next forwards `/api/dating/v1/*` to `http://127.0.0.1:3089/api/v1/*` (`next.config.ts` rewrites).
- Identity is shared. In merged mode (`UNIFIED_DATABASE_URL` set) the dating service reads the main app's `fo_session` cookie and queries the main DB's `Session`/`User` tables directly with SQL (`modules/dating/src/server/unified.ts:32-43`). The dating DB also keeps its own legacy `users.password_hash` and `user_sessions` tables (`001_initial.sql`).
- Host routing: `src/proxy.ts` rewrites `ADMIN_HOST` into `/admin/*`, redirects www to the apex domain, and sets edge-cache headers (`src/lib/edge-cache.ts`).
- More detail is in `docs/ARCHITECTURE.md` and `docs/MERGER_PLAN.md`.

## 3. Frontend
- **Routing:** almost every UI page goes through one catch-all, `src/app/[[...slug]]/page.tsx`. A client-side router (`src/components/discovery/router.tsx`, `experience.tsx`) picks the screen. The real Next pages are only these: legal (`src/app/(legal)/*`), `dating/[[...slug]]`, `things-to-do/*` (SEO) and sitemaps/og.
- **Component folders:** `src/components/discovery/*` (events, venues, communities, go-together, social feed, chat), `pages/*`, `account/*`, `admin/*`, `auth-gate/*`, `onboarding/*`, `dating/*` and a small design kit in `ui/*`.
- **Styling:** split across about 12 global CSS files (`src/app/discovery-*.css`, `social.css`, `dating.css`, `admin-console.css`, `states.css`, and others) plus Tailwind. `docs/DESIGN_SYSTEM.md` and `modules/dating/DESIGN_SYSTEM.md` are two separate design-system documents.

## 4. Backend
- **Main API:** one catch-all handler, `src/app/api/[...path]/route.ts` (1,277 lines). It matches routes with an `if (route === "...")` chain covering me, feed, auth/*, settings, creator/*, posts, follow, subscriptions/*, conversations, notifications, reports and admin/action. It then calls `discoveryDispatch` (`src/lib/discovery/dispatch.ts`), which sends work to `src/lib/discovery/handlers/*` (events, venues, communities, outings/go-together, social, search, geo, gate, admin, sources, unread, creator) and to `src/lib/admin/*` (admin-v2).
- **Dedicated route files:** OAuth/WorkOS start and callback, `webhooks/payments`, `jobs/run|status`, `media/[id]`, `slack/*`, `health`, `version` and `banner`.
- **Dating API:** Fastify routes in `modules/dating/src/server/app.ts` (1,617 lines). The full list is in `modules/dating/API_DOCUMENTATION.md`. It also has a websocket at `/api/v1/ws`.

## 5. Database overview
- **Main DB** (`prisma/schema.prisma`), by area:
  - Identity: User, UserProfile, UserSettings, Session, OAuthAccount, AccountToken, LoginCode, AgeVerification.
  - Creator economy (legacy "followersonly"): CreatorProfile, SubscriberProfile, Post, Media, PostMedia, Comment, Like, Bookmark, Follow, Subscription, MembershipTier, PostPurchase, Tip, PaymentTransaction, PaymentEvent, Payout.
  - Messaging: Conversation, ConversationParticipant, Message, Notification.
  - Discovery: Country, Region, City, Neighborhood, Venue, VenueReview, Organizer, Artist, Event, EventArtist, EventRsvp, EventInvite, EventTombstone, Category.
  - Social: Outing, OutingMember, Community, CommunityMember, Story, StoryView, SavedItem, UserBlock.
  - Ingestion: DataSource, ImportJob, ImportError, SourceRecord, DuplicateCandidate.
  - Ops: Report, AuditLog, RateLimit, PlatformSetting, FeatureFlag, Incident, SupportTicket, JobRun, SlackIdentity, SlackLinkCode, AiCover, GateEvent.
- The local DB name is still `followersonly` (`.env` `DATABASE_URL`, values not shown).
- **Dating DB:** users, profiles, discovery_preferences, profile_photos, likes, passes, matches, conversations, messages, message_receipts, notifications, subscriptions, entitlements, billing_events, blocks, reports, moderation_actions, verification_records, audit_events, interests, and more. See `modules/dating/DATABASE_SCHEMA.md`.
- In production both databases live on one Postgres instance (`docker-compose.vm.yml:34` points `DATING_DATABASE_URL` at `db:5432/dating`).

## 6. Auth
- **Session:** an opaque `fo_session` cookie. Only its SHA hash is stored in `Session.tokenHash`. Sessions last 7 days, the cookie is httpOnly and SameSite=Lax, and `secure` is set only in production (`src/lib/security.ts:77-98`).
- **Guards:** `viewer()` treats users without `ageConfirmedAt` as signed out. The other guards are `requireUser`, `requireCreator`, `requireAdmin` and `verifiedUser`. `checkOrigin` provides CSRF protection, and `rateLimit` is backed by the DB (`RateLimit` model).
- **Sign-in methods:** email code (`src/lib/login-code.ts`, `auth/code/request|verify`), WorkOS magic auth, and OAuth providers (`src/app/api/auth/oauth/[provider]/*`). Passwords were removed (`src/proxy.ts` redirects `/forgot-password`), but the `auth/login|register|forgot|reset` branches are still in the route chain (`route.ts:350`).
- **Admin:** role `ADMIN`, served on the separate host. The comment in `src/proxy.ts` says authorization is checked server-side per route.

## 7. API overview
- **Main:** `/api/<route>` goes through the catch-all and then the discovery dispatch. JSON bodies are capped at 64 KiB (`readBoundedBody`). Anonymous mutations are allow-listed (`src/lib/auth-gate/server.ts` `ANONYMOUS_MUTATIONS`).
- **Dating:** `/api/dating/v1/*`, which is proxied. Main paths: profile/me, profile/photos, discovery, discovery/:id/(like|pass), discovery/rewind, likes/, matches, conversations/:id/messages, users/:id/block|report, verification, notifications, subscriptions/checkout, webhooks/billing, admin/*, `DELETE /account`, unified/me and unified/enroll.
- There is no OpenAPI spec for the main API.

## 8. Integrations
- **Stripe:** live and sandbox, in the dating module only (`modules/dating/src/server/billing.ts`, `scripts/stripe-setup-live.ts`, `tests/stripe-live-billing.test.ts`).
- **Main-app payments:** these refuse to run unless `PAYMENT_MODE=sandbox` (`src/lib/payments.ts:42-48`). They use an HMAC sandbox provider and the header `x-fo-signature`.
- **Sign-in:** WorkOS and OAuth.
- **Email:** SMTP through nodemailer (`src/lib/mail.ts`).
- **Slack:** ops, commands, digest and identity linking (`src/lib/slack*.ts`, `src/app/api/slack/*`).
- **Monitoring:** Sentry (`sentry.*.config.ts`, `src/lib/sentry-scrub.ts`).
- **Search engines:** IndexNow (`src/lib/indexnow.ts`).
- **Hosting edge:** Cloudflare (tunnel, edge cache, insights).
- **Data sources:** event and venue import (`src/lib/aggregation/*`, `scripts/import-sources.ts`, with api.hel.fi, SerpAPI, sports and other sources; see `docs/data-sources`). AI covers come from `scripts/ai-covers.ts`.

## 9. Deployment
- **Production:** one Oracle ARM VM. `docker-compose.vm.yml` runs app, worker, PostGIS 17, Redis 7.4 (64 MB, no persistence), backup and cloudflared, with hard memory caps and a lower priority than the co-hosted "RAP" stack.
- **CI** (`.github/workflows/ci.yml`): lint, typecheck (both), vitest, dating tests, build, `npm audit`, docker build, and validation of `ops/deploy/docker-compose.prod.yml`.
- **Deploy** (`.github/workflows/deploy.yml`): runs on a CI pass on main. It builds an arm64 image to GHCR, then the VM runs `ops/vm/deploy-from-ci.sh` through a forced-command key, the workflow waits for the new SHA to go live, and it posts to Slack.
- **Image:** one Dockerfile builds Next and copies only the dating *server* (not the Vite client). The healthcheck is `/api/health/live`.
- **Runbooks:** `docs/ops/RUNBOOK.md`, `VM.md`, `MONITORING.md`, `SECRETS.md`. Secrets come from Infisical.

## 10. Business logic hotspots
- **Content access:** `canRead` / `canViewProfile` / `activeSubscription` (`src/lib/security.ts:152-227`), creator approval gates, and the adult-content gating in `src/lib/discovery/adult-content.ts`.
- **Events:** rules, RSVP and approvals, ICS, QR tickets (`src/lib/discovery/events-*.ts`, `handlers/events.ts`).
- **Go-together/outings** (`handlers/outings.ts`, `components/discovery/go-together.tsx`).
- **Search ranking** (`handlers/search.ts` `categoryWeights`).
- **Ingestion dedupe** (`DuplicateCandidate`, `scripts/link-event-venues.ts`).
- **Dating:** discovery filters, like/pass/match, match extend/expiry, and entitlements by plan (`entitlements` table) in `modules/dating/src/server/app.ts` / `features.ts`.

## 11. Shared components
- `src/components/ui/*` provides avatar, button, card, composer, cover-header, dropdown, empty-state, event-card, feed-post, form-field, modal, pill, skeleton, tabs and theme. Also shared: `avatar.tsx` (a duplicate of `ui/avatar.tsx`), `remote-img.tsx`, `social-shell.tsx`, `shell-rail.tsx`, and `admin/kit.tsx` (the admin's own kit).

## 12. Directory / module map (spec 4.2)
```
src/app/            catch-all page + catch-all API, legal, dating, things-to-do (SEO), sitemaps, og, covers
src/components/     discovery/ (27 files), pages/, account/, admin/, auth-gate/, onboarding/, dating/, ui/
src/lib/            security, queries, payments, mail, storage, oauth/workos, slack*, seo*, jobs/, admin/, aggregation/, discovery/ (+handlers/)
prisma/             schema.prisma (1,279 lines), 16 migrations, seed.ts
modules/dating/     server/ (Fastify), client/ (Vite SPA), migrations/, tests/, its own Dockerfile, compose.yaml, package.json, node_modules
scripts/            run-app, workers, import, backfills, stripe setup, two `_*-tmp.ts` files
ops/                deploy/ (Caddy + prod compose), vm/ (VM scripts), backup/, cloudflare/, slack/, github-workflows-pending/
tests/              vitest unit/db suites + e2e/
```
**Giant files (>600 lines):** `src/components/dating/dating-app.tsx` (2,392), `modules/dating/src/client/main.tsx` (2,246), `modules/dating/src/server/app.ts` (1,617), `src/app/api/[...path]/route.ts` (1,277), `src/components/discovery/go-together.tsx` (1,232), `communities.tsx` (1,057), `src/lib/discovery/handlers/events.ts` (959), `src/lib/seo.ts` (910), `venues.tsx` (721), `experience.tsx` (647), `admin/sources.tsx` (635).

**Duplicates:**
- The dating UI exists twice. `src/components/dating/dating-app.tsx` is a port of `modules/dating/src/client/main.tsx`, and 22 of 29 top-level components have the same names. Only the Next version ships, because the Dockerfile copies only the dating server.
- Two avatar components: `src/components/avatar.tsx` and `ui/avatar.tsx`.
- Two design-system docs.
- Two production deploy stacks: `ops/deploy/docker-compose.prod.yml` + Caddy (validated in CI) versus `docker-compose.vm.yml` + `ops/vm/*` (actually used by deploy.yml).
- Two local compose files: the root `compose.yaml` and `modules/dating/compose.yaml`.
- Two user, session, message, notification, subscription and report systems: the main Prisma DB and the dating SQL DB.

**Dead code candidates:**
- `scripts/_done-tmp.ts`, `scripts/_jobs-tmp.ts` (one-line minified helpers, not referenced from package.json).
- The dating Vite client and `@fastify/static` SPA serving (`app.ts:1609`), plus `react-router-dom` in the root dependencies.
- The password auth branches (`route.ts:350-358`) and the dating DB's `password_hash`/`auth_tokens`.
- `src/components/dating/phase9.tsx`, whose name comes from the build phase.
- Legacy creator-economy models (PostPurchase, Tip, Payout, MembershipTier) if the creator product is retired; to be confirmed with the product owner.
- `ops/github-workflows-pending/`.

**Inconsistent patterns:**
- Routing: an `if` chain in the catch-all versus `discoveryDispatch` handlers versus `admin-v2` versus dedicated route files.
- Data access: Prisma (main) versus raw `pg` with minified one-line handlers (dating `app.ts:366-367`).
- Navigation: `window.location` versus the router (7 lint warnings).
- `<img>` versus `next/image`.
- CSS: global CSS files versus Tailwind.

## 13. Technical debt
1. Catch-all API in one 1,277-line file with string matching. There is no per-route schema/OpenAPI, so it is hard to review authorization per route.
2. Client-side SPA router inside a Next catch-all page, which loses per-route server rendering, code-splitting and metadata (SEO pages work around this in `things-to-do/*`).
3. Duplicate dating UI (about 4,600 lines total), and dating server code written in dense minified style.
4. Two databases with overlapping concepts (users, messages, notifications, reports, subscriptions, blocks). The `UserBlock` table and the dating `blocks` table are not reconciled.
5. Two payment stacks: a sandbox-only HMAC provider in the main app, and Stripe live in dating.
6. Websocket fan-out uses an in-memory `sockets` Map (`app.ts:72-76`), so the dating service only works as a single instance.
7. Rate limiting runs on Postgres (`RateLimit`), which adds write load on every limited call.
8. DB-backed tests silently skip without a DB, so the coverage numbers overstate what is tested (see BASELINE).
9. CSS sprawl across about 12 global files.

## 14. Production risks
- **Single VM:** app, DB, Redis and both products share one Oracle VM and one Postgres instance, under memory caps with OOM preference against MDP. Redis has `noeviction`, a 64 MB limit and no persistence, so queued jobs are lost on restart.
- **Cross-DB coupling:** the dating service runs SQL against the main DB's `Session`/`User` tables (`unified.ts:39`). Any Prisma rename breaks dating at runtime, and no type check catches it.
- **Account deletion:** users have no self-service deletion in the main app (admin delete only, `src/components/admin/people.tsx:50`). Dating does have `DELETE /account`. This is a GDPR/App Store risk.
- **Dating availability at startup:** the dating service starts after Next, and `/api/dating/*` returns errors during cold start (`scripts/run-app.mjs:96`).
- **CSP:** `script-src 'unsafe-inline'` (`next.config.ts`).
- **CI checks the wrong compose file:** CI validates `ops/deploy/docker-compose.prod.yml`, but production runs `docker-compose.vm.yml`.

## 15. Areas needing investigation
- Whether `PAYMENT_MODE` is unset in production, which would leave creator subscriptions in the main app disabled (`docker-compose.vm.yml` does not set it; the root `compose.yaml` sets sandbox).
- Whether `UNIFIED_DATABASE_URL` is set in production, which decides which auth path the dating service uses.
- Whether the legacy dating `users` rows and the password path can be reached at all.
- Media storage: local volumes (`media`, `dating-media`) versus S3, and how backups cover them (`ops/backup`).
- Moderation queues: main `Report` versus dating `reports`/`moderation_actions`. Who handles each?
- Whether the creator-economy models and code (`creator-*`, `PostPurchase`, `Tip`, `Payout`) are still a product requirement.
