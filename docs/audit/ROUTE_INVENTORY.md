# Route Inventory (Phase 1, spec section 5.1)

Generated 2026-12-06 by static source analysis only (no runtime checks). Read-only audit; no application code changed.

## How routing works (read this first)

| Layer | File | Behaviour |
|---|---|---|
| Edge proxy (Next 16 "proxy", formerly middleware) | `src/proxy.ts`, `src/lib/discovery/admin-host.ts` | `/forgot-password`, `/reset-password` -> 308 `/login`. `www.*` -> 301 apex. **Admin host** (`ADMIN_HOST`, default `admin.meet-date-party.com`): `/`, `/home` rewrite to `/admin`; `/admin*`, `/dating/admin*`, `/api*`, `/_next*`, `/login*`, `/media*`, `/fonts*`, static files pass; any other 1-3 segment path rewrites to `/admin/<path>`; else 404. `robots.txt` on admin host = `Disallow: /`. **Public host**: `/admin*` and `/dating/admin*` are rewritten to a non-existent path, i.e. the normal 404 page. Proxy does NO authorization (admin-host.ts comment, proxy.ts:4). |
| Next rewrites | `next.config.ts` | `/:key([0-9a-f]{32}).txt` -> `/indexnow-key/:key`; `/api/dating/v1/:path*` -> Fastify dating service `127.0.0.1:${DATING_PORT}/api/v1/:path*`. |
| Catch-all page | `src/app/[[...slug]]/page.tsx` (225 lines) | Single server page that dispatches almost every UI route: admin console, discovery modules, auth, social/creator "Experience", and `/<username>` creator profiles. Client-side sub-routing then happens in `src/components/experience.tsx`, `src/components/discovery/router.tsx` and each discovery module. |
| Dating SPA | `src/app/dating/[[...slug]]/page.tsx` -> `src/components/dating/entry.tsx` -> `src/components/dating/dating-app.tsx` | Server checks sign-in only, then a `react-router-dom` `BrowserRouter basename="/dating"` renders sub-routes (dating-app.tsx:130-240). A second, standalone copy of the client exists at `modules/dating/src/client/main.tsx` (Vite build, routes at :108-330) - same route table; not served by the Next app (see CODE-003). |
| API | `src/app/api/[...path]/route.ts` (1277 lines) + `src/lib/discovery/dispatch.ts` + `src/lib/discovery/handlers/*` + `src/lib/admin/handler.ts`; Fastify `modules/dating/src/server/app.ts` | See API section. |

Legend: **Auth** = server-side enforcement (S = server redirect/404/403 before render; C = client-only prompt, data protected by API; - = public). Roles: ANY = any signed-in, age-confirmed, non-suspended user (`viewer()` in `src/lib/security.ts:49`); CREATOR = role CREATOR or ADMIN; ADMIN = role ADMIN; DATING-ADMIN = dating DB `users.role='admin'`.

Counts (UI routes, distinct patterns): Public 33, Auth/onboarding 14, Social 19, Dating 13, Messaging 6, Events/party 13, Profile 5, Subscription/payment 3, Settings 3, Admin 46 (+ host rewrites), Error/fallback 6. API: 16 Next file route handlers, 1 catch-all API dispatcher with ~30 prefixes (~200 sub-routes), ~45 Fastify dating endpoints + 1 WebSocket. Several routes appear in more than one group (noted).

---

## 1. Public website routes

| Route | File | Auth | Roles | Purpose |
|---|---|---|---|---|
| `/` | `[[...slug]]/page.tsx:212-224` -> `components/landing.tsx` + `onboarding/landing-live.tsx` | - (signed-in -> 302 `/home`) | all | Landing / sign-in hero, live events teaser |
| `/about` | `src/app/(legal)/about/page.tsx` | - | all | About page (shadows catch-all `/about`) |
| `/contact` | `src/app/(legal)/contact/page.tsx` (+ `contact-form.tsx`) | - | all | Contact form -> `POST /api/contact` |
| `/impressum` | `src/app/(legal)/impressum/page.tsx` | - | all | Legal imprint |
| `/privacy` | `src/app/(legal)/privacy/page.tsx` | - | all | Privacy policy |
| `/terms` | `src/app/(legal)/terms/page.tsx` | - | all | Terms |
| `/creators` | catch-all -> `experience.tsx:557` `CreatorsPage` | - | all | Creator directory |
| `/things-to-do` | `src/app/things-to-do/page.tsx` | - | all | SEO landing index |
| `/things-to-do/[city]` | `src/app/things-to-do/[city]/page.tsx`, `landing.tsx` | - | all | City SEO landing (404 unknown city, landing.tsx:63) |
| `/things-to-do/[city]/[topic]` | `src/app/things-to-do/[city]/[topic]/page.tsx` | - | all | City x topic SEO landing |
| `/discover` | catch-all -> `discovery/router.tsx` -> `discover.tsx:174 HubView` | - | all | Discovery hub |
| `/discover/search` | `discover.tsx:320 SearchView` | - | all | Unified search |
| `/cities` | `discover.tsx:551 CitiesIndex` | - | all | City list |
| `/cities/[slug]` | `discover.tsx:511 CityView` | - | all | City page |
| `/events` | `events.tsx:29` -> `ev-discover.tsx:36 EventsDiscover` | - | all | Event listing + filters |
| `/events/[slug]` | `ev-detail.tsx:45 EventDetail` | - (private/invite events gated by API) | all | Event detail, RSVP, ICS; removed events 301 to city (page.tsx:126-130) |
| `/events/calendar` | `ev-tickets.tsx:64 EventCalendar` | C | all | Calendar view (see CODE-013) |
| `/organizers` | `ev-people.tsx:118` | - | all | Organizer list |
| `/organizers/[slug]` | `ev-people.tsx:63` | - | all | Organizer profile |
| `/artists` | `ev-people.tsx:189` | - | all | Artist list |
| `/artists/[slug]` | `ev-people.tsx:95` | - | all | Artist profile |
| `/nightlife` | `nightlife.tsx:46 NightlifeGuide` | - | all | Nightlife guide (tabs tonight/weekend/upcoming) |
| `/nightlife/clubs` | `nightlife.tsx:37` -> `venues.tsx:27 VenueSearch` | - | all | Clubs & bars search |
| `/nightlife/clubs/[slug]` | `nightlife.tsx:31` -> `venues.tsx:236 VenueDetail` | - | all | Club detail |
| `/venues` | `venues.tsx:27` | - | all | Venue search + map |
| `/venues/[slug]` | `venues.tsx:236` | - | all | Venue detail, reviews, claim |
| `/communities` | `communities.tsx:113 Discover` | - | all | Community discovery |
| `/communities/[slug]` | `communities.tsx:348 CommunityPage` | - (private community content gated by API) | all | Community page/discussion/members/events |
| `/videos` | `social.tsx:13-14` | - server, C client (sign-in prompt) | ANY for content | Short videos feed |
| `/[username]` | catch-all page.tsx:194-211 -> `experience.tsx` `ProfilePage` | - (404 unless CREATOR/ADMIN with creator profile) | all | Creator public profile |
| `/[username]/posts` | same | - | all | Creator posts tab |
| `/[username]/media` | same | - | all | Creator media tab |
| `/robots.txt`, `/manifest.webmanifest`, `/sitemap.xml`, `/sitemaps/sitemap/[file]`, `/og/[...path]`, `/covers/[...key]`, `/<32hex>.txt` | `app/robots.ts`, `app/manifest.ts`, `app/sitemap.xml/route.ts`, `app/sitemaps/sitemap/[file]/route.ts`, `app/og/[...path]/route.tsx`, `app/covers/[...key]/route.ts`, `app/indexnow-key/[key]/route.ts` | - | all | SEO/asset endpoints (counted under API too) |

## 2. Registration and onboarding routes

| Route | File | Auth | Roles | Purpose |
|---|---|---|---|---|
| `/login` | page.tsx:161-176 -> `account/auth.tsx` -> `account/code-sign-in.tsx` | - (signed-in -> `next`/`/home`) | all | Email one-time-code sign-in + OAuth buttons |
| `/register` | same as `/login` | - | all | Same form (code sign-in creates account) |
| `/login` on admin host | page.tsx:163-169 -> `admin/staff-login.tsx` | - | staff | Staff-branded sign-in, `next` kept inside console |
| `/verify-email` | `auth.tsx:141-145` | - | all | One-button email verification using `?token=` |
| `/complete-profile` | page.tsx:147-152 -> `auth.tsx:128` | S (pending session required; age-confirmed -> `/home`) | pending OAuth user | Username + 18+/terms consent |
| `/welcome` | page.tsx:153-160 -> `onboarding/welcome.tsx:16` | S | ANY | First-run onboarding: city, interests, opt-ins |
| `/forgot-password`, `/reset-password` | proxy.ts:10-15 (308) and page.tsx:145 | - | all | Legacy; redirect to `/login` |
| `/api/auth/oauth/[provider]/start`, `.../callback`, `/api/auth/workos/start`, `/api/auth/workos/callback` | `src/app/api/auth/**/route.ts` | - | all | OAuth / WorkOS sign-in flows |
| `/dating/onboarding` | dating-app.tsx:206 `ProfileEditor onboarding` | S (sign-in) | ANY | Dating profile creation |
| `/dating/login`, `/dating/signup`, `/dating/forgot`, `/dating/verify`, `/dating/reset` | dating-app.tsx:141-145 `SharedAccountRedirect` | - | all | Redirect to shared `/login` |
| `/dating` (index) | dating-app.tsx:131-140 | S | ANY | -> `/dating/discover` or `/dating/onboarding`; non-enrolled users see `Enrollment` (DOB) (dating-app.tsx:2292) |

## 3. Social experience routes

| Route | File | Auth | Roles | Purpose |
|---|---|---|---|---|
| `/home` | page.tsx:178-193 -> `experience.tsx:565-585` | S | ANY | Home feed, stories, for-you, composer prompt |
| `/feed` | same | S | ANY | Feed (no stories) |
| `/explore` | `experience.tsx:557` | S | ANY | Creator list (identical to `/creators`) |
| `/search` | `experience.tsx:557` | S | ANY | Creator list only (no search UI of its own; see CODE-009) |
| `/bookmarks` | `experience.tsx:612`, `pages/bookmarks-page.tsx` | S | ANY | Saved posts |
| `/notifications` | `experience.tsx:630`, `pages/notifications-page.tsx` | S | ANY | Notifications (7s polling) |
| `/saved` | `social.tsx:15,194` | S | ANY | Saved events/venues/etc. |
| `/groups` | `communities.tsx:846 MyGroups` | S | ANY | My communities |
| `/networking` | `communities.tsx:883 Networking` | S | ANY | Professional networking |
| `/communities/new` | `communities.tsx:239` | S (privateLeaf) | ANY | Create community |
| `/creator/dashboard` | page.tsx creatorRoutes -> `account/pages.tsx:276 StudioDashboard` | S | CREATOR | Creator studio overview |
| `/creator/posts` | `experience.tsx:149`, `workspace-forms.tsx` | S | CREATOR | Own posts list |
| `/creator/posts/new` | `workspace-forms.tsx:16 Composer` | S | CREATOR | New post |
| `/creator/subscribers` | `StudioDashboard` | S | CREATOR | Subscribers |
| `/creator/earnings` | `StudioDashboard` | S | CREATOR | Earnings (sandbox) |
| `/creator/analytics` | `StudioDashboard` | S | CREATOR | Analytics |
| `/creator/settings` | `account/pages.tsx:372 StudioSettings` | S (any user; non-creators land here to apply) | ANY | Become-a-creator / creator settings |
| `/go-together` | `go-together.tsx:184 Hub` | S | ANY | Social outings hub (listed under Events too) |
| `/videos` | see Public | | | |

## 4. Dating experience routes (all under `/dating`, SPA; server check = sign-in only, `app/dating/[[...slug]]/page.tsx:6-8`)

| Route | Component (dating-app.tsx) | Auth | Roles | Purpose |
|---|---|---|---|---|
| `/dating/discover` | `Discover` :401 | S | ANY (enrolled) | Swipe deck, like/pass/interest, rewind |
| `/dating/people/:id` | `Person` :599 | S | ANY | Single profile view |
| `/dating/likes` | `Likes` :617 | S | ANY | Likes received/sent (tab + offset paging) |
| `/dating/matches` | `Connections` :714 | S | ANY | Matches list |
| `/dating/profile` | `OwnProfile` :948 | S | ANY | Own dating profile |
| `/dating/profile/edit` | `ProfileEditor` :996 | S | ANY | Edit profile/photos/prompts |
| `/dating/onboarding` | `ProfileEditor onboarding` | S | ANY | (see onboarding) |
| `/dating/preferences` | `Preferences` :1424 | S | ANY | Discovery preferences |
| `/dating/safety` | `Safety` :1777 | S | ANY | Block/report/verification/safety tips |
| `/dating/notifications` | `Notifications` :1595 | S | ANY | Dating notifications |
| `/dating/plans`, `/dating/checkout`, `/dating/settings`, `/dating/account` | see Subscription / Settings | | | |
| `/dating/admin` | `Admin` :2056 | S sign-in + client role check; API enforces `role='admin'`; only reachable on admin host (proxy hides on public host) | DATING-ADMIN | Dating ops (verifications, photos, reports, user status) |
| `/dating/*` (unknown) | :230-239 `Empty "This page wandered off."` | S | ANY | SPA 404 (HTTP 200) |

## 5. Messaging routes

| Route | File | Auth | Roles | Purpose |
|---|---|---|---|---|
| `/messages` | `experience.tsx:631`, `pages/messages-page.tsx` | S | ANY | Direct messages (7s polling) |
| `/creator/messages` | same | S | CREATOR | Creator inbox |
| `/chats` | `social.tsx:249 Chats` | S | ANY | Group/outing/community chats |
| `/chats/[id]` | `social.tsx:16` -> `soc-chat.tsx ChatPanel` | S (membership enforced by API) | participant | Chat thread |
| `/dating/messages` | `Connections messages` dating-app.tsx:202 | S | ANY | Dating conversations |
| `/dating/messages/:id` | `Chat` dating-app.tsx:772 | S (membership enforced by Fastify `member()` app.ts:112) | match participant | Dating chat (WebSocket `/api/dating/v1/ws`) |

## 6. Events and party routes

| Route | File | Auth | Roles | Purpose |
|---|---|---|---|---|
| `/events/new` | `ev-form.tsx:376 EventCreate` | S (privateLeaf `new`) | ANY | Create event |
| `/events/tickets` | `ev-tickets.tsx:11 MyTickets` | C only (CODE-013) | ANY | My tickets/QR |
| `/events/[slug]/manage` | `ev-manage.tsx:18` | S sign-in; manager check in API (`events.ts:646` `requireManager`) | owner/organizer/ADMIN | Manage RSVPs, invites, cancel |
| `/events/[slug]/check-in` | `ev-manage.tsx:233` | S sign-in; API `requireManager` (events.ts:629) | owner/organizer/ADMIN | Door check-in by ticket code |
| `/organizers/[slug]/dashboard` | `ev-manage.tsx:341` | C only; API owner check (events.ts:793) | organizer owner/ADMIN | Organizer dashboard |
| `/venues/new` | `venues.tsx:603 VenueSubmit` | S | ANY | Submit venue |
| `/venues/favorites` | `venues.tsx:573` | C only | ANY | Favourite venues |
| `/nightlife`, `/nightlife/clubs[/slug]` | see Public | | | |
| `/go-together` | `go-together.tsx:184 Hub` | S | ANY | Outings hub |
| `/go-together/new` | `go-together.tsx:409` | S | ANY | Create outing |
| `/go-together/event/[eventId]` | `go-together.tsx:851 EventCompanions` | S | ANY | Find companions for an event |
| `/outings`, `/outings/[id]` | `go-together.tsx:62 / :985 OutingDetail` | S (host-only actions enforced in API outings.ts:335,346) | ANY / host | Outing detail, join, chat, cancel |

## 7. Profile routes

| Route | File | Auth | Roles | Purpose |
|---|---|---|---|---|
| `/[username]`, `/[username]/posts`, `/[username]/media` | page.tsx:194-211, `pages/profile-page.tsx` | - | all | Creator profile (only CREATOR/ADMIN usernames resolve) |
| `/go-together/settings` | `go-together.tsx:579 ProfileSettings` | S | ANY | Social profile & privacy, block list |
| `/dating/profile`, `/dating/profile/edit` | see Dating | | | |

## 8. Subscription and payment routes

| Route | File | Auth | Roles | Purpose |
|---|---|---|---|---|
| `/subscriptions` | `account/pages.tsx:159 SubscriptionsPage` | S | ANY | Creator subscriptions: cancel/renew/refund (sandbox) |
| `/dating/plans` | dating-app.tsx:1642 `Plans` | S | ANY | Dating plans; `POST /subscriptions/checkout` -> Stripe redirect |
| `/dating/checkout` | dating-app.tsx:1756 `Checkout` | S | ANY | Return-from-checkout status page |

## 9. Account settings routes

| Route | File | Auth | Roles | Purpose |
|---|---|---|---|---|
| `/settings` | `account/pages.tsx:95 SettingsPage`, `workspace-forms.tsx:168 SettingsForm` | S | ANY | Name, username, avatar, notification/message/privacy toggles, resend verification |
| `/dating/settings` | dating-app.tsx:208-223 `SettingsPage` :1509 | S | ANY | Dating settings, logout -> `/login` |
| `/dating/account` | dating-app.tsx:1911 `Account` | S | ANY | Dating account, delete dating account; links to `/settings` |

## 10. Administrative routes

All via catch-all page.tsx:109-121: server checks `viewer()`; not signed in -> `/login?next=`; signed in but not ADMIN or suspended -> inline "Staff only" page (HTTP 200). On the public host proxy turns every `/admin*` into a 404 before this runs. On the admin host `/`, `/home` -> `/admin`, `/<x>` -> `/admin/<x>`. Every admin API re-checks role (see API section). Component switch: `src/components/admin/console.tsx:81-120`.

| Route | Component | Purpose |
|---|---|---|
| `/admin` | `ops.tsx:16 AdminDashboard` | Dashboard, queue badges |
| `/admin/users` | `people.tsx:71` | Users: suspend, role, delete |
| `/admin/staff` | `people.tsx:97` | Staff list |
| `/admin/moderation`, `/admin/reports` (alias) | `trust.tsx:22` | Reports / moderation queue |
| `/admin/blocks` | `content.tsx:34` | User blocks |
| `/admin/creators` | `content.tsx:7` | Creator verification |
| `/admin/age` | `trust.tsx:74` | Age checks |
| `/admin/dating`, `/admin/matches` (alias) | `console.tsx:68 Dating` | Dating overview |
| `/admin/events` | `listings.tsx:22` | Events moderation |
| `/admin/venues` | `listings.tsx:73` | Venues |
| `/admin/organizers` | `listings.tsx:137` | Organizers |
| `/admin/nightlife` | `listings.tsx:126` | Nightlife listings |
| `/admin/categories` | `insights.tsx:149` | Taxonomy |
| `/admin/communities` | `content.tsx:119 AdminCommunitiesV3` | Communities |
| `/admin/posts`, `/admin/content` (alias) | `content.tsx:52` | Posts |
| `/admin/comments` | `content.tsx:79` | Comments |
| `/admin/outings` | `content.tsx:97` | Outings |
| `/admin/sources`, `/admin/imports`, `/admin/duplicates`, `/admin/geo` | `sources.tsx AdminSources` | Data sources, import runs, dedup, geo |
| `/admin/jobs` | `ops.tsx:81` | Background jobs |
| `/admin/plans` | `billing.tsx:9` | Plans |
| `/admin/subscriptions` | `billing.tsx:33` | Subscriptions |
| `/admin/purchases`, `/admin/payments`, `/admin/transactions` (aliases) | `billing.tsx:51` | Purchases |
| `/admin/refunds` | `billing.tsx:67` | Refunds |
| `/admin/revenue` | `billing.tsx:108` | Revenue |
| `/admin/payouts` | `trust.tsx AdminPayouts` | Payouts |
| `/admin/support` | `ops.tsx:104` | Support tickets (from /contact) |
| `/admin/flags` | `ops.tsx:151` | Feature flags |
| `/admin/announcements` | `ops.tsx:183` | Site banner |
| `/admin/integrations` | `ops.tsx:251` | Integrations (Slack link) |
| `/admin/config` | `insights.tsx:225` | Platform config |
| `/admin/incidents` | `ops.tsx:213` | Incidents |
| `/admin/usage` | `ops.tsx:269` | Usage |
| `/admin/seo` | `ops.tsx:279` | SEO |
| `/admin/analytics` | `insights.tsx:85` | Analytics |
| `/admin/audit` | `ops.tsx:296 AdminAuditV3` | Audit log |
| `/admin/security` | `ops.tsx:296 AdminAuditV3 security` | Security events |
| `/admin/<unknown known-module>` | console.tsx:120 | "Unknown admin screen" (only for names in `adminModules` not in switch) |
| `/dating/admin` | dating-app.tsx:2056 | Dating ops (admin host only) |

## 11. Error and fallback routes

| Route | File | Purpose |
|---|---|---|
| Not found (any unmatched, `notFound()`, hidden admin on public host) | `src/app/not-found.tsx` | 404 page, noindex |
| Segment error boundary | `src/app/error.tsx` | "We couldn't load this page" + retry (no Sentry capture, CODE-017) |
| Root error boundary | `src/app/global-error.tsx` | Captures to Sentry |
| Admin "Staff only" | page.tsx:113-119 | Signed-in non-admin on admin route (HTTP 200) |
| Admin "Unknown admin screen" | console.tsx:120 | |
| Dating SPA fallback | dating-app.tsx:230-239 | Soft 404 |
| No `loading.tsx` files exist anywhere in `src/app` | - | Loading UI is per-component |

## 12. API routes

### 12.1 Next file-based route handlers

| Route | File | Auth | Purpose |
|---|---|---|---|
| `GET /api/health` | `api/health/route.ts` | - | Health |
| `GET /api/version` | `api/version/route.ts` | - | Git SHA |
| `GET /api/banner` | `api/banner/route.ts` | - | Site banner |
| `GET /api/media/[id]` | `api/media/[id]/route.ts` -> `lib/storage.ts:84 readMedia` | per-media: owner/ADMIN, avatar/cover visibility, post `canRead`, message participant | Private media proxy |
| `POST /api/jobs/run`, `GET /api/jobs/status` | `api/jobs/*/route.ts` | Bearer `JOB_SECRET` | Refresh jobs |
| `POST /api/ops/sentry-test` | `api/ops/sentry-test/route.ts` | Bearer `JOB_SECRET` (timing-safe, 404 otherwise) | Sentry test |
| `POST /api/slack/commands`, `POST /api/slack/interactions` | `api/slack/*/route.ts` | Slack signature | Slack ops |
| `GET/POST /api/slack/link` | `api/slack/link/route.ts` | `requireAdmin` + origin | Link staff Slack identity |
| `POST /api/webhooks/payments` | `api/webhooks/payments/route.ts` | HMAC signature (`processPaymentEvent`) | Sandbox payment events |
| OAuth/WorkOS start/callback (4) | `api/auth/**` | - | Sign-in |
| `GET /covers/[...key]`, `/og/[...path]`, `/sitemap.xml`, `/sitemaps/sitemap/[file]`, `/indexnow-key/[key]` | see Public | - | Assets/SEO |

### 12.2 Catch-all `/api/[...path]` (`src/app/api/[...path]/route.ts`)

Global: all non-GET -> `checkOrigin` + global rate limit (route.ts:131-134); all non-GET require a viewer unless in `ANONYMOUS_MUTATIONS` (route.ts:138). Then `discoveryDispatch` (dispatch.ts) by first segment, else legacy handlers.

| Prefix | Owner | Auth model |
|---|---|---|
| `geo`, `cities`, `health` | `handlers/geo.ts` | public |
| `events`, `organizers`, `artists`, `tickets` | `handlers/events.ts` | public reads with `canViewEvent`; mutations `signedIn` + `requireManager` (owner/organizer/admin) / `admin` for moderate |
| `venues` | `handlers/venues.ts` | public reads; edit `canEditVenue`; status/claim approve/review remove `admin` |
| `outings`, `go-together` | `handlers/outings.ts` | signed-in; host checks |
| `communities` | `handlers/communities.ts` | membership/role checks (`amAdmin`, OWNER) |
| `stories`, `social`, `profile/me/*`, `blocks`, `saved`, `chats` | `handlers/social.ts` | signed-in; participant checks |
| `search`, `discover`, `recommendations` | `handlers/search.ts` | public / viewer-aware |
| `creator` (new), `tiers`, `tips`, `ppv` | `handlers/creator.ts` | creator ownership; buyer-scoped `confirm` (see CODE-001) |
| `admin-v2` | `handlers/admin.ts:457` | `admin(ctx)` before routing |
| `reports-v2` | `handlers/admin.ts:490` | signed-in |
| `admin-sources` | `handlers/sources.ts:114` | `admin(ctx)` |
| `unread-counts` | `handlers/unread.ts` | signed-in |
| `gate-events` | `handlers/gate.ts` | anonymous by design (telemetry) |
| `console` | `lib/admin/handler.ts:111` | `requireStaff` before routing |
| `contact` | `lib/admin/handler.ts:121` | public, IP rate limit, honeypot |
| legacy GET `me`, `creators`, `feed`, `profile/:username`, `dashboard`, `admin`, `notifications`, `subscriptions`, `conversations`, `conversations/:id`, `comments/:postId` | route.ts:143-268 | per-handler `requireUser/requireCreator/requireAdmin`; `thread()` checks participant (queries.ts:335) |
| legacy POST `auth/code/request`, `auth/code/verify`, `auth/logout`, `auth/resend`, `auth/verify`, `auth/oauth/complete`, `auth/login|register|forgot|reset|password` (410) | route.ts:271-446 | public / pending |
| legacy POST `settings`, `creator/profile`, `creator/verification`, `uploads`, `posts`, `posts/:id/(delete|like|bookmark|comments)`, `follow`, `subscriptions/(checkout|confirm|cancel|renew|refund)`, `conversations`, `conversations/:id/(read|messages)`, `notifications/read`, `reports`, `admin/action` | route.ts:440-1260 | `requireUser` (route.ts:440) + ownership asserts; `admin/action` `requireAdmin` |

### 12.3 Fastify dating service (`modules/dating/src/server/app.ts`, exposed at `/api/dating/v1/*`)

Every route goes through `route()` (app.ts:353-364): auth by default via `getUser`; `/auth/*` returns 409 in unified mode; non-GET requires matching Origin (app.ts:319-327); global rate limit 200/min.

| Method + path (`/api/v1` prefix) | Line | Auth / authz |
|---|---|---|
| GET `/unified/me`, POST `/unified/enroll` | 366-367 | public (shared session cookie) |
| GET `/health` | 368 | public |
| POST `/auth/logout`, `/auth/refresh` | 377-412 | user |
| GET/PATCH `/profile/me`, PATCH `/profile/preferences` | 413-551 | own |
| POST `/profile/photos`, DELETE `/profile/photos/:id`, PATCH `/profile/photos/order` | 552-658 | own (`user_id=$2`; order validated against own ids) |
| GET `/media/:id` | 659 | owner / admin / eligible / active match |
| GET `/discovery`, GET `/options`, GET `/discovery/:id`, POST `/discovery/rewind`, POST `/discovery/:id/(like|pass|interest)` | 683-870 | user; `eligible()` filter |
| GET `/likes/(received|sent)` | 872 | own |
| GET `/matches`, GET `/matches/:id`, POST `/matches/:id/extend`, DELETE `/matches/:id` | 903-1003 | `$2 IN(user_a,user_b)` |
| GET/POST `/conversations`, GET/POST `/conversations/:id/messages`, POST `/conversations/:id/(read|delivered)` | 1004-1115 | `member()` (app.ts:112) |
| POST/DELETE `/users/:id/block`, GET `/blocks`, POST `/users/:id/report` | 1116-1174 | user |
| GET `/verification`, POST `/verification/photo` | 1175-1232 | own |
| PATCH `/admin/verifications/:id` | 1233 | `role='admin'` |
| GET `/notifications`, PATCH `/notifications/:id/read` | 1271-1292 | own |
| DELETE `/account` | 1293 | own |
| GET `/subscriptions`, POST `/subscriptions/checkout` | 1322-1350 | own; Stripe |
| POST `/webhooks/billing` | 1351 | Stripe signature, origin-exempt |
| GET `/admin/overview`, POST `/admin/users/:id/status`, PATCH `/admin/photos/:id`, PATCH `/admin/reports/:id` | 1440-1567 | `role='admin'` |
| GET `/ws` (WebSocket) | 1568 | Origin + session; typing events require `member()` |
