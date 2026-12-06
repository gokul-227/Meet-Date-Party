# Issue Register: Code Audit (Phase 1)

Source: static reading of the code on 2026-12-06. Nothing here was reproduced in a browser or against a running server unless stated. "Confirmed" means the code path was read end to end; runtime/environment facts that were not observed are called out. Visual observations belong to the browser-audit agent.

## Authorization / IDOR review summary

Reviewed every mutating and id-addressed endpoint in `src/app/api/[...path]/route.ts`, `src/lib/discovery/handlers/{events,venues,outings,communities,social,creator,admin,sources}.ts`, `src/lib/admin/handler.ts`, the Next file route handlers, and the Fastify dating service (`modules/dating/src/server/app.ts`).

- **No confirmed IDOR found.** Id-addressed reads/writes are scoped by owner/participant in the query or by an explicit assert, e.g. `thread()` participant check (`src/lib/queries.ts:335-342`), conversation POST (`route.ts:1014-1022`), post delete (`route.ts:724-728`), subscription cancel/confirm/refund scoped to `userId` (`route.ts:931-982`), event RSVP decisions scoped to `eventId` (`events.ts:579`), `requireManager` on manage/check-in/invite (`events.ts:629,647,919-925`), tier/ppv ownership (`creator.ts:84-116,198`), community member actions (`communities.ts:150-170`), dating `member()` (`app.ts:112-122`), match ops `$2 IN(user_a,user_b)` (`app.ts:933,955,989`), photo delete `user_id=$2` (`app.ts:623`), media `readMedia` (`src/lib/storage.ts:84-124`).
- **Admin APIs** all check role server-side before routing: `admin-v2` (`handlers/admin.ts:459`), `admin-sources` (`sources.ts:114`), `console` (`lib/admin/handler.ts:113`), legacy `admin` / `admin/action` (`route.ts:185,1119`), `api/slack/link` (`requireAdmin`), dating `/admin/*` (`app.ts:1235,1442,1487,1518,1557`). Admin pages check role server-side (`[[...slug]]/page.tsx:109-121`). Proxy hides `/admin` on the public host but is not relied on for authz.
- The most significant authorization-adjacent finding is a **business-logic bypass** (CODE-001), not an IDOR.

---

## Issues

### CODE-001 - Paid creator content can be unlocked without paying (self-confirm sandbox payments, prod compose uses sandbox)
- **Route:** `POST /api/subscriptions/confirm`, `POST /api/subscriptions/refund`, `POST /api/tiers/confirm`, `POST /api/ppv/:purchaseId/confirm`, `POST /api/tips/:id/confirm`; UI `/subscriptions`, creator profiles `/[username]`
- **Description:** After `subscriptions/checkout` creates a PENDING transaction, the *buyer* can call `subscriptions/confirm` which calls `sandboxEvent(payment.id, "payment.succeeded")` and grants access. Same pattern for tiers/PPV/tips. The only guard is `paymentProvider()` asserting `PAYMENT_MODE === "sandbox"`.
- **Evidence:** `src/app/api/[...path]/route.ts:926-938` (confirm), `:972-983` (refund); `src/lib/discovery/handlers/creator.ts:94-100, 225-230, 257`; `src/lib/payments.ts:42-49, 197-211`; `ops/deploy/docker-compose.prod.yml:47` sets `PAYMENT_MODE: sandbox`. `docs/ops/RUNBOOK.md:91` says sandbox until live-payment approval.
- **Repro (not executed):** as verified user B, `POST /api/subscriptions/checkout {creatorId, idempotencyKey}` -> `POST /api/subscriptions/confirm {transactionId}` -> subscriber-only posts of creator now readable.
- **Expected:** subscriber-only/PPV content is only unlocked by a real, provider-verified payment, or monetisation UI is not offered in production while sandbox.
- **Actual:** any verified user can self-grant entitlements in production if the deployed env equals the repo compose file.
- **Root cause:** Verified in code: sandbox flow exposes buyer-side confirmation; production config keeps sandbox. Runtime env value on the VM **not verified**.
- **Severity:** P1 (P0 if real creators are currently selling content). **Type:** Confirmed bug (code path) / environment unverified.
- **Recommendation:** In production, disable `subscriptions/confirm|refund`, `tiers/confirm`, `ppv/*/confirm`, `tips/*/confirm` (or gate them to ADMIN/test accounts) until a real provider is wired; or hide paid subscription/PPV UI when `NODE_ENV=production && PAYMENT_MODE=sandbox`. Note the dating module already uses Stripe live (`modules/dating/src/server/billing.ts`) - align.
- **Regression risk:** Medium (sandbox E2E tests rely on confirm; `tests/creator-db.test.ts`, `tests/security-review.test.ts`).
- **Verification:** integration test asserting 403/404 for confirm in production mode; check VM env `PAYMENT_MODE`.
- **Status:** Open

### CODE-002 - No self-service account deletion or data export for the main account
- **Route:** `/settings`
- **Description:** The settings page and API offer no "delete my account" or export. Only the dating sub-account can be deleted (`DELETE /api/dating/v1/account`, `app.ts:1293`; `/dating/account`). Admin-only deletion exists (`components/admin/people.tsx:50`).
- **Evidence:** grep for `delete-account|account/delete|Delete my account` across `src/components src/lib src/app` returns only the admin console; `route.ts:447-490` `settings` handler has no delete path; `account/pages.tsx:95-158`.
- **Expected:** EU users can erase their account (GDPR Art. 17) and ideally export data, from settings.
- **Actual:** must contact support.
- **Severity:** P1 (compliance) . **Type:** Feature request (compliance gap).
- **Recommendation:** add `POST /api/account/delete` with re-auth (email code) + confirmation, cascading/anonymising; add export.
- **Regression risk:** Medium (FK cascades, payments retention rules in `admin/people.tsx` note).
- **Verification:** E2E: create user, delete, confirm sign-in fails and PII removed.
- **Status:** Open

### CODE-003 - Two diverging copies of the dating client
- **Route:** `/dating/*`
- **Description:** `src/components/dating/dating-app.tsx` (2392 lines, served by Next) and `modules/dating/src/client/main.tsx` (2246 lines, Vite SPA) implement the same route table (main.tsx:108-330 vs dating-app.tsx:130-240) with differences (e.g. auth routes redirect vs render `<Auth/>`). Fixes applied to one will not reach the other.
- **Evidence:** file sizes and route tables above.
- **Expected:** one source of truth.
- **Severity:** P2. **Type:** Tech debt.
- **Recommendation:** delete or archive the Vite client if unused in deployment (check `modules/dating/Dockerfile`, `vite.config.ts`), or extract shared components.
- **Regression risk:** Low-Medium (dating Playwright tests under `modules/dating/tests` may target the Vite build).
- **Verification:** confirm which bundle prod serves; run both test suites.
- **Status:** Open

### CODE-004 - Dating screens have no loading state (blank/empty flashes, stale errors)
- **Route:** all `/dating/*` using `useLoad`
- **Description:** `useLoad` returns `{data, error, reload}` only; `data` is `null` both while loading and when failed. Screens render nothing or an empty state until data arrives; on a failed reload the previous data stays visible with an error.
- **Evidence:** `src/components/dating/dating-app.tsx:291-307`; consumers e.g. `Discover` :401-410, `Likes` :620, `Chat` :775-781, `Plans` :1643, `Admin` :2062.
- **Expected:** explicit loading skeleton per screen (a `ProfileCardSkeleton` exists in `dating/skeleton.tsx` but is only used for the chunk load).
- **Severity:** P2. **Type:** Suspected bug (UX) - unverified visually.
- **Recommendation:** add `loading` to `useLoad`; render skeletons; distinguish empty vs error.
- **Regression risk:** Low. **Verification:** throttle network, open `/dating/discover`, `/dating/likes`.
- **Status:** Open

### CODE-005 - Dating API client crashes on non-JSON responses
- **Route:** all `/dating/*`
- **Description:** `api()` does `JSON.parse(await res.text())` before checking `res.ok`. A 502/504 HTML page from Caddy/Next rewrite (dating service down) or an empty body throws `SyntaxError: Unexpected token <`, which is shown verbatim via `ErrorNote`.
- **Evidence:** `src/components/dating/api.ts:6-19`. Also WebSocket `JSON.parse(e.data)` without try (`dating-app.tsx:102`).
- **Expected:** friendly "Dating is temporarily unavailable" message and retry.
- **Severity:** P2. **Type:** Suspected bug (code-confirmed parse order; message not observed).
- **Recommendation:** check content-type / wrap parse; map 5xx to friendly text.
- **Regression risk:** Low. **Verification:** stop dating service (port 3089) and load `/dating/discover`.
- **Status:** Open

### CODE-006 - Dating admin requests admin data before role check and on every keystroke
- **Route:** `/dating/admin`
- **Description:** `useLoad("/admin/overview?search=...")` runs before `if (me.role !== "admin")`, so non-admins trigger a 403 request; the URL includes the search text so each keystroke refetches (no debounce). Heading still says "PAIRLY OPERATIONS" (legacy brand).
- **Evidence:** `dating-app.tsx:2056-2073`.
- **Severity:** P3. **Type:** Tech debt / UX opportunity. (Server enforces role, so no exposure.)
- **Recommendation:** gate fetch on role; debounce search; rebrand heading.
- **Regression risk:** Low. **Verification:** network panel on `/dating/admin`.
- **Status:** Open

### CODE-007 - Dating chat header/actions missing when match is not in first 50
- **Route:** `/dating/messages/:id`
- **Description:** Chat finds its match via `useLoad("/matches?limit=50")` then `items.find(conversation_id === id)`. For users with >50 matches the match is `undefined`: header/peer info missing and the Safety link becomes `/safety?user=undefined`.
- **Evidence:** `dating-app.tsx:779-782`, `:826`. Server offers `GET /matches/:id` (`app.ts:929`) but the client has a conversation id, not match id.
- **Expected:** chat header always resolves the peer.
- **Severity:** P2. **Type:** Suspected bug (needs >50 matches to reproduce).
- **Recommendation:** add `GET /conversations/:id` returning match + peer, use it in Chat.
- **Regression risk:** Low. **Verification:** seed 60 matches, open the oldest conversation.
- **Status:** Open

### CODE-008 - Dating discovery loads and filters all candidates in memory per request
- **Route:** `GET /api/dating/v1/discovery` (`/dating/discover`)
- **Description:** Each call fetches all eligible ids, all liked/passed ids, filters with `Array.includes` (O(n*m)), loads intentions for all unseen, ranks, then slices the page.
- **Evidence:** `modules/dating/src/server/app.ts:683-719`.
- **Severity:** P2. **Type:** Tech debt (performance; scales poorly with users).
- **Recommendation:** push exclusion/ranking/limit into SQL (NOT EXISTS + ORDER BY + LIMIT), or use a Set at minimum.
- **Regression risk:** Medium (ranking semantics in `features.ts rankByIntent`). **Verification:** load test with 10k profiles; compare results.
- **Status:** Open

### CODE-009 - Social Experience fetches the full creator list on every route; `/search` and `/explore` are just the creator list
- **Route:** `/home`, `/feed`, `/notifications`, `/messages`, `/settings`, `/creator/*`, `/search`, `/explore`
- **Description:** `loadFor()` always awaits `api("creators")` before the route's own data, serialising two requests and loading data not used on most pages. `/search` (a protected route) renders only `CreatorsPage` with no query input of its own; real search lives at `/discover/search`.
- **Evidence:** `src/components/experience.tsx:146`, `:557`; `[[...slug]]/page.tsx:29-39`.
- **Severity:** P2 (perf) / P3 (UX). **Type:** Tech debt + UX opportunity.
- **Recommendation:** fetch creators only on `/creators`, `/explore`; redirect `/search` -> `/discover/search`.
- **Regression risk:** Low. **Verification:** network panel on `/notifications`.
- **Status:** Open

### CODE-010 - Inconsistent confirmation patterns (native `confirm()` vs in-app dialogs)
- **Route:** `/events/[slug]/manage`, `/outings/[id]`, stories, `/communities/[slug]`, `/admin/duplicates`
- **Evidence:** `discovery/ev-manage.tsx:102`, `discovery/go-together.tsx:1110`, `discovery/soc-stories.tsx:264`, `discovery/communities.tsx:498`, `admin/sources.tsx:473` use `window.confirm`; elsewhere `experience.tsx` `ask()` dialog, `admin/kit.tsx:232 ConfirmDialog`, dating `Confirm` (:924).
- **Severity:** P3. **Type:** UX opportunity.
- **Recommendation:** use one `ConfirmDialog` component.
- **Regression risk:** Low (E2E tests may auto-accept dialogs). **Verification:** visual.
- **Status:** Open

### CODE-011 - `/verify-email` without token posts `{token: null}`
- **Route:** `/verify-email`
- **Description:** The page always shows a "Verify email" button; with no `?token` it sends `token: null` and surfaces the server validation error.
- **Evidence:** `src/components/account/auth.tsx:120, 141-145`; server handler `route.ts:370`.
- **Expected:** "This link is incomplete - request a new one" with resend.
- **Severity:** P3. **Type:** Suspected bug (UX).
- **Regression risk:** Low. **Verification:** open `/verify-email` with no query and click.
- **Status:** Open

### CODE-012 - Soft 404s in discovery modules
- **Route:** e.g. `/nightlife/foo`, `/go-together/foo`, `/discover/foo`, `/communities/x/y`, `/videos/x`, `/events/x/y/z`
- **Description:** Server accepts up to 4 segments for discovery heads (`page.tsx:124`); client modules fall back to the default view for unknown sub-paths (`nightlife.tsx:29-45`, `go-together.tsx:62-72`, `discover.tsx:580-586`, `communities.tsx:57-63`). Unless `discoveryMetadata` returns MISSING for these, they render with 200 and a canonical equal to the bogus path (`page.tsx:96`).
- **Severity:** P3. **Type:** Suspected bug (SEO) - verify HTTP status.
- **Recommendation:** whitelist sub-paths per module server-side; `notFound()` otherwise.
- **Regression risk:** Low. **Verification:** `curl -I` the paths above.
- **Status:** Open

### CODE-013 - Private pages not guarded server-side (client sign-in prompt only)
- **Route:** `/events/tickets`, `/events/calendar`, `/venues/favorites`, `/organizers/[slug]/dashboard`, `/videos`
- **Description:** `privateLeaf` covers only `new|manage|edit|check-in` (`page.tsx:61`), so these pages SSR as public (with `SeoSummary` and indexable metadata unless `discoveryMetadata` says otherwise) and rely on the client/API. Data is protected by the API, so this is consistency/SEO, not exposure.
- **Evidence:** `[[...slug]]/page.tsx:56-61, 131-132`; components `ev-tickets.tsx:11`, `venues.tsx:573`, `ev-manage.tsx:341`, `social.tsx:13`.
- **Severity:** P3. **Type:** Inconsistent permissions (UX/SEO).
- **Recommendation:** add `tickets`, `favorites`, `dashboard` to `privateLeaf` (or a per-module list) and NOINDEX them; `privateLeaf` also contains unused `edit`.
- **Regression risk:** Low. **Verification:** signed-out `curl -I /events/tickets` should 307 to `/login`.
- **Status:** Open

### CODE-014 - Protected-route redirect drops the destination
- **Route:** `/home`, `/settings`, `/messages`, `/creator/*`, etc.
- **Description:** Signed-out access redirects to bare `/login` (no `next`), unlike discovery/admin/welcome which add `?next=`.
- **Evidence:** `[[...slug]]/page.tsx:182-184` vs `:111, :132, :156`.
- **Severity:** P3. **Type:** Confirmed bug (UX).
- **Recommendation:** `redirect("/login?next=" + encodeURIComponent(route))`.
- **Regression risk:** Low. **Verification:** signed out, open `/messages`, sign in, observe landing page.
- **Status:** Open

### CODE-015 - Reserved-username list misses real top-level routes
- **Route:** `/[username]`
- **Description:** Usernames are checked against a fixed list (`route.ts:58-100`) that omits `welcome`, `complete-profile`, `things-to-do`, `contact`, `impressum`, `covers`, `sitemaps`, `og`, `staff`, `support`, `help`. A creator named e.g. `contact` or `impressum` gets a profile URL that is shadowed by the app-dir page.
- **Severity:** P3. **Type:** Confirmed bug (code).
- **Recommendation:** derive reserved list from route config; add missing entries; migrate any existing conflicts.
- **Regression risk:** Low. **Verification:** DB query for usernames in the missing set.
- **Status:** Open

### CODE-016 - `error.tsx` does not report errors
- **Route:** all (segment error boundary)
- **Description:** `src/app/error.tsx:6` ignores the `error` prop - no `Sentry.captureException`, no digest shown to user for support. `global-error.tsx:12-15` does capture.
- **Severity:** P3. **Type:** Confirmed (code) tech debt / observability gap.
- **Recommendation:** mirror `global-error.tsx`; show `error.digest`.
- **Regression risk:** Low. **Verification:** throw in a client component, check Sentry.
- **Status:** Open

### CODE-017 - Dead legacy admin/social code paths
- **Route:** `/admin*` (legacy), Experience
- **Description:** `[[...slug]]/page.tsx:51-58 adminRoutes` and `experience.tsx:155,634 AdminPanel` (`workspace-forms.tsx:378`) are unreachable because the console branch (`page.tsx:109`) handles all those paths first. Unused exports: `AdminCommunities` (`admin/listings.tsx:171`), `AdminSeo`/`AdminAudit` (`admin/insights.tsx:117,306`), `AdminPayments` (`admin/trust.tsx:105`). `route === "/creator"` handling in Experience is unreachable (`/creator` 404s via username lookup).
- **Severity:** P3. **Type:** Tech debt.
- **Recommendation:** remove after confirming with tests.
- **Regression risk:** Low. **Verification:** `tsc --noEmit` + tests after removal.
- **Status:** Open

### CODE-018 - Monolithic files hamper review of authz-critical code
- **Route:** API + several UIs
- **Evidence:** `src/app/api/[...path]/route.ts` 1277 lines; `dating-app.tsx` 2392; `go-together.tsx` 1232; `communities.tsx` 1057; `modules/dating/src/server/app.ts` 1617; `discovery/venues.tsx` 721.
- **Severity:** P2. **Type:** Tech debt.
- **Recommendation:** split legacy API into handler modules like `lib/discovery/handlers/*`; split SPA screens per file.
- **Regression risk:** Medium. **Verification:** existing API tests.
- **Status:** Open

### CODE-019 - Polling every 7s regardless of tab visibility
- **Route:** `/messages`, `/creator/messages`, `/notifications`
- **Evidence:** `experience.tsx:203-226` (`setInterval` 7000ms, no `document.visibilityState` check, no backoff).
- **Severity:** P3. **Type:** Tech debt (performance/cost).
- **Recommendation:** pause when hidden; back off; or reuse the dating WebSocket pattern / SSE.
- **Regression risk:** Low. **Verification:** background tab, observe network.
- **Status:** Open

### CODE-020 - Host-based decisions trust `X-Forwarded-Host`
- **Route:** proxy, `/login` (staff vs public)
- **Description:** `src/proxy.ts:19` and `[[...slug]]/page.tsx:163` prefer the `x-forwarded-host` header. Caddy normally overwrites it, and authz is enforced server-side, so impact is limited to which UI/branding renders.
- **Severity:** P3. **Type:** Suspected (hardening).
- **Recommendation:** use `host` only, or trust `x-forwarded-host` only from known proxies.
- **Regression risk:** Low. **Verification:** `curl -H 'X-Forwarded-Host: admin.meet-date-party.com' https://meet-date-party.com/` against prod and observe.
- **Status:** Open

### CODE-021 - Non-admin on admin route gets HTTP 200 "Staff only"
- **Route:** `/admin*` (admin host)
- **Evidence:** `[[...slug]]/page.tsx:113-119` returns JSX (status 200) rather than 403.
- **Severity:** P3. **Type:** UX opportunity / monitoring correctness.
- **Recommendation:** use Next `forbidden()` (experimental `authInterrupts`) or set status via a route handler.
- **Regression risk:** Low. **Verification:** `curl -I` as non-admin.
- **Status:** Open
