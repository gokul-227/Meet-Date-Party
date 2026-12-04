# creator-admin agent report (phase 12, PART 9, phase 16 trust & safety) — 2026-12-04

## Implemented
- **Creator monetization (sandbox, ADR-009).** Membership tier CRUD (max 10 active, archive instead of delete),
  tier checkout through the existing Subscription/PaymentTransaction + `sandboxEvent` flow at the tier price,
  per-post tier gating and PPV price set by the author, PPV purchases (PostPurchase PENDING, then a signed sandbox
  event; only verified events move it to SUCCEEDED), tips (no self-tips, blocked-term screen on notes, creator
  notified on success), earnings v2 (subscriptions + PPV + tips by month, fee from `creator.platformFeePercent`,
  default 20, net, available balance), payout requests (Payout PENDING_REVIEW, serializable balance check), and
  analytics v2 (new subscribers by month, active subscribers, revenue by source, top posts by reactions).
- **Access rule** (`creator-access.ts`): owner/admin always; tier-gated posts need an active subscription with
  priceCents >= tier price; PPV posts need a SUCCEEDED purchase; tier+PPV unlock with either.
  `canReadPpvOrTier(postId, user)` is exported; the canRead() integration request is in schema-requests.md.
- **Signed events for PPV/tips** (`creator-payments.ts`): same HMAC-SHA256 + PAYMENT_WEBHOOK_SECRET, 5-minute
  window, PaymentEvent idempotency with payload hash, serializable transaction, `paymentProvider()` sandbox gate,
  state machine PENDING→SUCCEEDED|FAILED, SUCCEEDED→REFUNDED.
- **Admin console** (`/admin/*`): grouped sidebar covering all 24 modules with pending-count badges; it links to
  the legacy dashboard/users/creators/reports/content/transactions pages and to /dating/admin (dating, matches).
  Pages with real data: events (review queue, publish/reject/cancel/hide/feature), organizers (verify),
  venues (submissions approve/reject, hide/restore, claimed list + revoke claim), nightlife (both, filtered),
  communities (remove/restore), moderation (unified Report queue across 8 target types, resolve with
  REMOVE_CONTENT / SUSPEND_USER / none, or dismiss), age verification, payments (subscriptions + PPV + tips),
  payouts (approve/reject), subscriptions, analytics, SEO (city index status + sitemap/robots links),
  categories (CRUD + "Seed defaults" from taxonomy.ts), config (allow-listed JSON settings), audit (search +
  cursor paging). sources/imports/duplicates/geo render `AdminSources` from the Data agent's sources.tsx.
- **Admin host routing**: `src/proxy.ts` (Next 16 Proxy) + pure `adminHostDecision()`: on ADMIN_HOST (default
  admin.meet-date-party.com) `/` → `/admin`, `/events` → `/admin/events`; only /admin, /api, /_next, /login,
  /media, /fonts and static files are served; other paths 404; robots.txt there is `Disallow: /`; rewritten pages
  get `x-robots-tag: noindex`. Public host untouched.
- **SEO**: `src/app/sitemap.ts` (home + hubs, indexable cities, up to 5000 upcoming PUBLIC PUBLISHED non-adult
  events, ACTIVE non-adult venues, PUBLIC non-removed communities) and `src/app/robots.ts`.
- **Trust & safety**: `admin-moderation.ts` (`screenText`, `screen`, `blockedTerms`, `limitFor` rate-limit
  presets), `docs/program/TRUST_AND_SAFETY.md` (age assurance, adult gating, moderation, NCII takedown, payment
  compliance gate).
- **CreatorExtras({ username })**: visitors see tiers (join), locked posts (unlock/read) and tips, each with an
  explicit "Confirm sandbox payment" step; the creator viewing their own profile gets tier management, post
  gating, earnings/payout and analytics.

## Files
Created: src/lib/discovery/{creator-access,creator-payments,creator-earnings,admin-moderation,admin-config,admin-host}.ts,
src/components/admin/{kit,listings,trust,insights}.tsx, src/components/discovery/creator-extras.tsx, src/proxy.ts,
src/app/sitemap.ts, src/app/robots.ts, tests/{creator-access,creator-payments,creator-earnings,creator-db,admin-auth,admin-host}.test.ts,
docs/program/TRUST_AND_SAFETY.md, this report. Appended: docs/program/schema-requests.md.
Replaced stubs: src/lib/discovery/handlers/{creator,admin}.ts, src/components/admin/console.tsx, src/app/discovery-admin.css.

## API routes
- `GET tiers?creator=` · `POST tiers` · `POST tiers/:id/update|archive|checkout` · `POST tiers/confirm` · `POST tiers/assign`
- `GET ppv?creator=` · `GET ppv/:postId` · `POST ppv/:postId/price|purchase` · `POST ppv/:purchaseId/confirm`
- `GET tips` · `POST tips` · `POST tips/:id/confirm`
- `GET creator/tiers` · `GET creator/earnings-v2` · `POST creator/earnings-v2/payout` · `GET creator/analytics-v2` (all other creator/* → null)
- `admin-v2/{overview, events[/:id/publish|reject|cancel|hide|unhide|feature|unfeature], venues[/:id/approve|reject|hide|restore|revoke-claim], organizers[/:id/verify|unverify], communities[/:id/remove|restore], reports[/:id/resolve|dismiss], age[/:id/approve|reject], payments, payouts[/:id/approve|reject], subscriptions, analytics, seo, categories[, /seed, /:id/update], config, audit}` — admin() first, mutations audited.
- `POST reports-v2`, `GET reports-v2/mine` (reportsHandler; needs the dispatch.ts mapping requested).

## Tests
`npx vitest run tests/creator-access.test.ts tests/creator-payments.test.ts tests/creator-earnings.test.ts tests/creator-db.test.ts tests/admin-auth.test.ts tests/admin-host.test.ts tests/security.test.ts`
→ 7 files, 95 tests passed. admin-auth checks 401/403 (anonymous, SUBSCRIBER, CREATOR) for GET and POST on every
admin-v2 module and action with a db mock that throws if touched. creator-db runs PPV + tip flows against the local
DB with prefixed rows and cleans up (PaymentEvent idempotency rows are left, they have no foreign keys).
`npx eslint` on all owned files: 0 errors. `npx tsc --noEmit`: the only error in my files is
`console.tsx: Cannot find module './sources'` until the Data agent creates sources.tsx.

## Known gaps / requests to the architect
- Integrate `canReadPpvOrTier` into `canRead()` and the feed serializer, and map `reports-v2` in dispatch.ts (see schema-requests.md). Until then, legacy feeds do not enforce tier/PPV gating.
- No external webhook endpoint for PPV/tip events (the legacy API's checkOrigin blocks external POSTs); confirmation is the in-app signed sandbox event, like subscriptions.
- Tier upgrades during an active period are refused (the existing subscription event asserts no active period).
- Venue claims: no claim-request model, so only revoke is possible (schema follow-up suggested). Event "feature" uses a `featured` tag; "hide" sets UNLISTED.
- Mount `<CreatorExtras username=…/>` on creator profiles; add a "Report" button calling `reports-v2` in other modules.
- TRUST_AND_SAFETY.md is a policy draft for owner and counsel review; no age-assurance provider or NCII hash matching is integrated.
