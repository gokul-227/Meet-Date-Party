# Feature and phase inventory

Updated 2026-11-18. This checklist distinguishes implementation from verification and external production dependencies. See FINAL_VERIFICATION.md for final executed results.

## Phase 1 — Environment

- [x] Inspected workspace and empty existing Followers_Only folder; preserved unrelated repositories.
- [x] Verified installed REA6.8.0 by real MCP calls and Node22.23.4 doctor.
- [x] Connected authorized Chrome using WebSocket-only endpoint; documented scenario-mode limitation.
- [x] Started isolated loopback PostgreSQL; resolved dependencies without requiring Docker.

## Phase 2 — Reference research

- [x] REA observations of Home/profile/discovery/settings/notifications/messages list/collections.
- [x] Generic observations retained; no personal account values, creator assets or secrets copied.
- [x] Inaccessible and unverified reference states explicitly identified.
- [x] Original FollowersOnly identity and design tokens documented.

## Phase 3 — Architecture

- [x] Next.js/React/TypeScript/Tailwind application with Prisma/PostgreSQL.
- [x] Relational profiles, posts/media/interactions, subscriptions/transactions/events/payouts, conversations/members/messages, notifications/reports/audits, settings/sessions/tokens/rate limits.
- [x] Three versioned migrations including media foreign keys and money/ownership-related CHECK constraints.
- [x] Idempotent fictional seed and original local artwork; production seed disabled.
- [x] Local environment/database scripts and example environment.

## Phase 4 — Consumer design

- [x] Shared desktop shell, discovery rail, mobile navigation and additional destinations menu.
- [x] Public brand pages, discovery/search/category filtering and creator cards.
- [x] Dynamic profile, posts/media tabs, cover/avatar, subscription/follow/message actions.
- [x] Paginated feed, lock previews, actual protected media, likes/comments/bookmarks/reporting.
- [x] Common loading, error, retry, empty and confirmation states.

## Phase 5 — Backend

- [x] Register/login/logout/verification/recovery/reset/password change and session revocation.
- [x] User settings, privacy/messaging preferences, profile images and creator onboarding.
- [x] Ownership, subscriber entitlement and admin checks on every protected command.
- [x] Posts/drafts/edit/delete, media purposes, interactions and feed pagination.
- [x] Follows, notifications/read state, direct conversations/history/read state/attachments.
- [x] Database rate limits, bounded request bodies, CSRF origin checks, audits and safe DTOs.

## Phase 6 — Creator and administration

- [x] Creator overview, post management, subscriber list, sandbox earnings/transactions and analytics from database records.
- [x] Creator settings and manual verification review workflow.
- [x] Creator messaging uses durable direct messages and bounded polling updates.
- [x] Admin users/roles/suspension, creators/review, reports/resolution, content/removal/restoration, transaction review and audits.
- [x] Server-rendered page guards as well as API authorization.

## Phase 7 — Payments and media

- [x] Payment provider interface, explicit sandbox checkout/confirmation, signed events, replay checks, transactional access grant, cancellation/expiry/renewal preferences and refunds.
- [x] Financial dashboards use persisted sandbox provider events; no real-world payment success is simulated.
- [x] Private local and S3 adapters; file signature/type/size/ownership validation; authorized media proxy.
- [x] MP4/WebM attachment/playback and processing-state architecture.
- [ ] Real payment-provider account, charging/automatic renewals/payouts — external production integration, intentionally unavailable.
- [ ] Production private bucket/SMTP configuration, scanning/transcoding service and age/identity assurance — external deployment prerequisites.

## Phase 8 — QA/refinement

- [x] Security review fixes for private profiles, safe creator serialization, session rotation, transaction invariants and production gates.
- [x] Unit security/payment tests and real PostgreSQL API lifecycle tests.
- [x] Initial browser authentication/feed/settings tests; final responsive/route suite recorded separately.
- [x] Known-vulnerability dependency audit remediation.

## Phase 9 — Final verification

- [x] Final TypeScript/lint/format/unit/integration/browser/build/audit checks passed.
- [x] All36required routes and all6viewport widths verified.
- [x] Running local app and final report delivered.

Executed counts/results and production limitations are recorded in FINAL_VERIFICATION.md; checklist items do not substitute for that evidence.

## Phase 10: Ideas, invites and share cards (December 2026)

- [x] Public date and outing ideas per city from real listings, with filters and a minimum-data rule for indexing.
- [x] Personal invite links, list of people who joined, share buttons on events, communities and outings.
- [x] Shared outings readable without an account: title, time, place, free places and the host's first name only
  (no members, surnames or usernames; invite-only outings never show). The guest signs up only when sending an
  answer; the request is sent after one confirm tap once signed in.
- [x] /go-together written for "going to a concert or event alone": open public outings (facts only), safety rules,
  first step without an account.
- [x] Public city calendars to subscribe to (/calendar/<city>.ics, per topic) and a "This week in <city>" widget
  (/embed/<city>) with a copy-the-code box on city pages. Rules in docs/ops/SEO.md ("Public feeds outside our pages").
- [x] Own share cards for events, communities, cities, outings, ideas and invites.
- [x] "From around the web": public posts about going out from Mastodon hashtags and open feeds whose terms allow an
  excerpt with a link, labelled "From <source>", never as member posts; Discuss, Share with a community, Plan an
  outing, Report, Hide; staff feeds, posts and block list; kept 30 days; noindex. See docs/ops/WEB_POSTS.md.

Details: [GROWTH.md](GROWTH.md).

## Route coverage

| Area | Required routes | Backing behavior |
| --- | --- | --- |
| Public | /, /about, /creators, /terms, /privacy, /ideas, /ideas/[city], /join, /outings/[id] (public outings) | Original brand/discovery and informational policies |
| Auth | /login, /register, /forgot-password, /reset-password, /verify-email | Server authentication and mail/token workflows |
| Subscriber | /invite, /home, /feed, /explore, /search, /notifications, /messages, /subscriptions, /bookmarks, /settings | Persisted API data and account-scoped operations |
| Creator profiles | /[username], /[username]/posts, /[username]/media | Dynamic creator lookup and server-filtered feed/media |
| Creator studio | /creator/dashboard, /creator/posts, /creator/posts/new, /creator/subscribers, /creator/earnings, /creator/analytics, /creator/messages, /creator/settings | Role-scoped management and actual database aggregates |
| Administrator | /admin, /admin/users, /admin/creators, /admin/reports, /admin/content, /admin/transactions | Admin-only review/mutation APIs with audit notes |

Unknown routes return a real404. Unauthenticated private-page visits redirect to login; non-admin requests cannot access administrative pages or APIs.
