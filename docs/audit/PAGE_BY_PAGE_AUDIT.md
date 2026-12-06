# Page-by-Page Audit (code-based, spec section 5.2)

Date: 2026-12-06. Method: static reading of source. Every "E. Visual" item is **unverified visually** (a separate agent does browser checks); where nothing could be judged from code the section says so. Issue IDs refer to `docs/audit/ISSUE_REGISTER_CODE.md`. Route list: `docs/audit/ROUTE_INVENTORY.md`.

Shorthand used in A: Auth S = enforced server-side before render; C = client-only prompt (API still enforces data access).

## Cross-cutting findings (apply to many entries; not repeated below)

- **Single catch-all page** `src/app/[[...slug]]/page.tsx` decides auth for nearly every route. Server-side checks: admin (role + suspended, :109-121), discovery private heads/leafs (:131-132), social/creator protected sets (:178-193), creator role (:186-191). Public profile 404 via DB lookup (:194-211).
- **Social "Experience"** (`src/components/experience.tsx`, 647 lines) renders `/home`, `/feed`, `/explore`, `/search`, `/creators`, `/bookmarks`, `/notifications`, `/messages`, `/subscriptions`, `/settings`, `/creator/*`, auth pages and creator profiles from one component with route-string branching (:146-191, :548-640). Each route load does `api("me")` then `api("creators")` then the route's data, sequentially (CODE-009). Errors render a single `role="alert"` banner with Retry (:541-546). A shared `ask()` dialog (`<dialog>`, :109-121) is used for confirmations.
- **Discovery router** (`src/components/discovery/router.tsx`) wraps modules in `SocialShell`; public pages get server-prefetched first-page data (`prefetchDiscovery`, page.tsx:137) and `SeoSummary`. Data hooks `useApi` (`ev-common.tsx:67-97`) expose `loading/error/reload`; shared `Loading`, `ErrorBox` (retry), `Empty`, `NeedSignIn` components (`ev-common.tsx:259-302`). Good baseline for loading/empty/error.
- **Dating SPA** (`src/components/dating/dating-app.tsx`, 2392 lines): `useLoad` has no loading state (CODE-004); API client parse issue (CODE-005); a duplicate client exists (CODE-003). Realtime via WebSocket (:96-120) with reconnect.
- **Admin console** (`src/components/admin/*`) uses a shared kit (`admin/kit.tsx`: `useAdmin`, `Loading`, `Failure`, `Empty`, `Table`, `Pager`, `Drawer`, `ConfirmDialog` with typed-confirm and reason). Consistent loading/empty/error/confirm patterns.
- **A11y (code level):** form controls are generally labelled (label or aria-label counts match input counts in `ev-form.tsx`, `go-together.tsx`, `venues.tsx`, `communities.tsx`, `workspace-forms.tsx`, `dating-app.tsx`, admin files). Images reviewed carry `alt`. Minor: `discovery/shell-widgets.tsx:142` `div role="menu"` with `onClick` (no keyboard handler; children are links). No skip-link issue found (`id="main-content"` used in states). Contrast/focus order: unverified visually.
- **Confirmations:** mixed native `confirm()` and in-app dialogs (CODE-010).
- **Security headers** set globally (`next.config.ts` CSP, XFO DENY, nosniff); CSP allows `'unsafe-inline'` scripts (needed by Next inline scripts; consider nonces later).

---

# 1. Public

### `/` - Landing
- **A.** File: `[[...slug]]/page.tsx:212-224`, `components/landing.tsx`, `onboarding/landing-live.tsx`. Area: public/marketing. Auth: none; signed-in -> 302 `/home`. Roles: all. Purpose: sign-in hero + live events teaser.
- **B.** `Landing` receives `oauthProviders` (WorkOS or builtin), renders `LandingLive` (server component, live events) and `SeoSummary`. Sign-in buttons / CTA to `/login`. No forms besides provider buttons (unverified exact markup).
- **C.** None found in code. Server `viewer()` call on every anonymous hit (force-dynamic) - cacheable via edge cache (`lib/edge-cache.ts`) only for anonymous without session cookie.
- **D.** Landing and `/login` are separate entry points to the same code sign-in; consider single CTA. Unverified.
- **E.** Unverified visually.
- **F.** `force-dynamic` on the whole catch-all; landing relies on Cloudflare caching for anonymous users.
- **G.** None.
- **H.** Keep; measure LCP (browser agent). Complexity low.

### `/about`, `/privacy`, `/terms`, `/impressum`
- **A.** Files: `src/app/(legal)/{about,privacy,terms,impressum}/page.tsx`, layout `(legal)/layout.tsx`. Public static content. Roles: all.
- **B.** Static legal text; links. No API calls.
- **C.** Catch-all also lists `/about`, `/terms`, `/privacy` in `publicRoutes` (page.tsx:19-28) and Experience has branches for them; app-dir pages shadow these, so those branches are dead (CODE-017).
- **D.** None from code. **E.** Unverified visually. **F.** Static - fine. **G.** None.
- **H.** Remove dead catch-all handling. Low complexity.

### `/contact`
- **A.** `src/app/(legal)/contact/page.tsx`, `contact-form.tsx`. Public. Purpose: support/press/legal contact.
- **B.** Form -> `POST /api/contact` (`lib/admin/handler.ts:121-128`): IP rate limit 5/h, honeypot `website`, zod input, creates support ticket.
- **C.** None found. **D.** Confirm success state wording (unverified). **E.** Unverified visually. **F.** Fine.
- **G.** Anonymous mutation intentionally allowed (`ANONYMOUS_MUTATIONS`); rate-limited. OK.
- **H.** Fine as is.

### `/creators` (also `/explore`, `/search` when signed in)
- **A.** `experience.tsx:557` -> `pages/creators-page.tsx:15`. Public (`/creators`); `/explore`, `/search` require sign-in (S). Purpose: creator directory.
- **B.** Uses `creators` loaded in `loadFor` (`api("creators")`, experience.tsx:146); `CreatorsPage` has one search/filter input (labelled).
- **C.** `/search` shows the same list, no search of its own (CODE-009).
- **D.** Three URLs for one screen; confusing naming vs `/discover/search`.
- **E.** Unverified visually. **F.** Whole list fetched (server `creatorCards` limit unknown - not read). **G.** Private profiles filtered by `creatorCards`/`canViewProfile` (not deeply read).
- **H.** Redirect `/search` -> `/discover/search`, `/explore` -> `/creators`. Low.

### `/things-to-do`, `/things-to-do/[city]`, `/things-to-do/[city]/[topic]`
- **A.** `src/app/things-to-do/**`, `landing.tsx`. Public SEO landings. Roles: all.
- **B.** Server components; `resolveLanding` (landing.tsx:58-63) `notFound()` for unknown city/topic, `permanentRedirect` for aliases; `landingMetadata` (:99).
- **C.** None found. **D.** n/a. **E.** Unverified visually.
- **F.** `force-dynamic` - consider ISR/revalidate for SEO pages. **G.** None.
- **H.** Add caching (revalidate). Low.

### `/discover` (hub), `/discover/search`, `/cities`, `/cities/[slug]`
- **A.** `discovery/discover.tsx` (`HubView` :174, `SearchView` :320, `CityView` :511, `CitiesIndex` :551). Public. Purpose: discovery hub, unified search, city pages.
- **B.** `SearchBox` (:139), `AdultToggle` (:165), event tiles, city tiles; API `discover?${qs}`, `cities/${slug}`; server prefetch.
- **C.** Unknown sub-paths (`/discover/foo`) render the hub (CODE-012).
- **D.** Empty state text for cities refers to admins importing from GeoNames (discover.tsx:562) - internal wording shown to users.
- **E.** Unverified visually. **F.** Prefetched first page avoids post-hydration fetch (good). **G.** Adult content toggle gated (`adultOptIn`) server-side.
- **H.** User-facing empty copy; 404 unknown sub-paths. Low.

### `/events` - Events discovery
- **A.** `events.tsx:29` -> `ev-discover.tsx:36 EventsDiscover`; `ev-filter-sheet.tsx`, `ev-list.tsx`. Public.
- **B.** Filters (date sheet :306, category/price via `FilterSheet`), day-grouped list (`ev-list.tsx:99`), `InterestedButton` (`ev-list.tsx:15`, sign-in gated), map (`discovery/map.tsx`). API `events`, `events/facets`.
- **C.** Not observed. **D.** Unverified. **E.** Unverified visually.
- **F.** Large module split into dynamic chunks (good). **G.** Blocked creators excluded server-side (`events.ts:120`).
- **H.** Browser agent to check filter UX. Low.

### `/events/[slug]` - Event detail
- **A.** `ev-detail.tsx:45` (517 lines). Public; private/invite-only events via API `canViewEvent`/invite token. Server 301s deleted events (page.tsx:126-130).
- **B.** RSVP (`events.ts rsvp`), ICS download (`events/:slug/ics`), share, attendees (`ev-people`), go-together link, tickets QR, manager links.
- **C.** Not observed in code.
- **D.** Unverified.
- **E.** Unverified visually.
- **F.** ICS `no-store` fine.
- **G.** Attendance visibility respects `showAttendance` (`events.ts:572`). Invite token hashed (`events.ts:921`).
- **H.** Fine.

### `/organizers`, `/organizers/[slug]`, `/artists`, `/artists/[slug]`
- **A.** `ev-people.tsx:118, :63, :189, :95`. Public.
- **B.** Lists with search (`aria-label` present :197), create-organizer inline form (:158), profile head + event sections (:19-62). API `organizers/...`.
- **C/D.** Not observed. **E.** Unverified visually. **F.** Not observed. **G.** `canManage` computed server-side (`events.ts:782`).
- **H.** Fine.

### `/nightlife`, `/nightlife/clubs`, `/nightlife/clubs/[slug]`
- **A.** `nightlife.tsx:29-45`, guide :46; venues components reused. Public.
- **B.** Tabs (tonight/weekend/upcoming), genre filter, adult toggle; clubs = `VenueSearch` with preset categories.
- **C.** Any other sub-path renders the guide (CODE-012).
- **D/E.** Unverified visually. **F/G.** Same as venues.
- **H.** 404 unknown paths.

### `/venues`, `/venues/[slug]`
- **A.** `venues.tsx:27 VenueSearch`, `:236 VenueDetail` (721-line file). Public; review/claim/save need sign-in (API).
- **B.** Search + filters (category, open now, price, rating, distance, sort), map with bbox follow, list panel; detail: reviews (create/edit/delete mine), claim form (min 10 chars), admin status + review removal, save.
- **C.** Not observed.
- **D.** Admin moderation controls rendered inline on public page for admins (acceptable; consider moving to console).
- **E.** Unverified visually.
- **F.** Map bbox refetch - check debouncing (not verified).
- **G.** Edit gated by `canEditVenue` (`venues.ts:305`), admin actions `admin(ctx)` (:313,:356,:381).
- **H.** Split file. Medium.

### `/communities`, `/communities/[slug]`
- **A.** `communities.tsx:113 Discover`, `:348 CommunityPage` (1057-line file). Public listing; private community content gated by API.
- **B.** Cards, join/leave, discussion (`Discussion` :543, `ReactionBar` :633), members management (`Members` :677: approve/reject/ban/unban/promote/demote/remove), events, chat, edit, delete (native confirm :498).
- **C.** Not observed; server enforces roles (`communities.ts:150-220`).
- **D.** Native confirm (CODE-010).
- **E.** Unverified visually. **F.** Large single file. **G.** OK server-side.
- **H.** Split components. Medium.

### `/videos`
- **A.** `social.tsx:13-14, :23 Videos`. Server: public head; client requires sign-in (`SignInPrompt`). C.
- **B.** Video cards, comments (:147).
- **C.** Public SSR with sign-in prompt only (CODE-013).
- **D.** Anonymous visitors land on a sign-in wall at a public URL. **E.** Unverified visually.
- **F/G.** API-protected. **H.** Either make teaser public or mark private server-side. Low.

### `/[username]`, `/[username]/posts`, `/[username]/media` - Creator profile
- **A.** page.tsx:194-211 (404 unless CREATOR/ADMIN, not suspended) -> `experience.tsx:600-611` `ProfilePage` (`pages/profile-page.tsx`). Public; locked content per subscription.
- **B.** Cover/avatar, follow, subscribe (`subscriptions/checkout` + `confirm`), message (`POST conversations`), tabs posts/media, feed with like/bookmark/comment/report/delete (experience.tsx:244-400), 18+ gate.
- **C.** Subscribe flow lets the buyer self-confirm (CODE-001). Username collisions with app routes (CODE-015).
- **D.** Report reason uses free-text prompt with 10-char minimum (experience.tsx:289) - consider categories.
- **E.** Unverified visually.
- **F.** Profile + feed fetched client-side after `me` and `creators` (CODE-009).
- **G.** Private profiles via `canViewProfile`; explicit content via `explicitVisible`.
- **H.** Fix CODE-001; server-render profile header for SEO. Medium.

# 2. Auth / onboarding

### `/login`, `/register`
- **A.** page.tsx:161-176 -> `experience.tsx` -> `account/auth.tsx:126` -> `account/code-sign-in.tsx` (245 lines). Public. Signed-in -> `next` (validated same-origin path, page.tsx:173) or `/home`.
- **B.** Email input -> `auth/code/request`; code input -> `auth/code/verify`; OAuth/WorkOS buttons; `oauthError` display. Both routes identical.
- **C.** None found; `next` validated against `//` and `/\` (good).
- **D.** `/register` and `/login` render the same form - fine but titles should differ (COPY map auth.tsx:~90).
- **E.** Unverified visually. **F.** Experience loads `creators` even on auth pages (CODE-009).
- **G.** Code endpoints rate-limited (`login-code.ts`), codes TTL. Not deep-reviewed.
- **H.** Skip creators fetch on auth routes. Low.

### `/login` on admin host (Staff login)
- **A.** page.tsx:163-169 -> `admin/staff-login.tsx:6`. Public. Host decided via `x-forwarded-host` (CODE-020).
- **B.** Staff-branded code sign-in; `next` restricted to console paths.
- **C–F.** Not observed / unverified visually. **G.** Role checked after sign-in on `/admin`. **H.** Fine.

### `/verify-email`
- **A.** `auth.tsx:141-145`. Public. Purpose: confirm email via `?token`.
- **B.** One button -> `act("auth/verify", {token})`.
- **C.** Missing-token case posts null (CODE-011). **D.** Requires an extra click instead of auto-verifying; acceptable (prevents link scanners) but explain why.
- **E.** Unverified visually. **F.** n/a. **G.** Token single-use (server, not deep-read). **H.** Handle missing/expired token with resend. Low.

### `/complete-profile`
- **A.** page.tsx:147-152; `auth.tsx:128-140`. S (pending session). Purpose: username + consent after OAuth.
- **B.** `AccountForm` username + consent checkbox -> `auth/oauth/complete` -> `/welcome?next=`.
- **C.** None found. **D–F.** Unverified. **G.** Username reserved list incomplete (CODE-015). **H.** Fine.

### `/welcome`
- **A.** page.tsx:153-160 -> `onboarding/welcome.tsx:16` (170 lines). S. Purpose: city, interests, opt-ins.
- **B.** City picker, interest chips, opt-ins; saves via `profile/me`; `next` validated.
- **C.** Not observed. **D.** Unverified (skip option?). **E.** Unverified visually. **F/G.** Fine.
- **H.** Fine.

### `/forgot-password`, `/reset-password`
- **A.** `proxy.ts:10-15` 308 -> `/login`. Legacy. No UI.
- **H.** Keep redirect.

### `/dating` (index), `/dating/login|signup|forgot|verify|reset`, `/dating/onboarding`
- **A.** `app/dating/[[...slug]]/page.tsx` (S sign-in, no `next` param) + dating-app.tsx:130-147, `Enrollment` :2292 (DOB enrol in unified mode), `ProfileEditor onboarding` :996.
- **B.** Enrollment form -> `POST /unified/enroll {dob}`; ProfileEditor: name/bio/gender/intention/prompts/photos upload/reorder/delete, location consent.
- **C.** `redirect("/login")` without `next` (dating page.tsx:7) - users return to `/home`, not dating (same family as CODE-014). `useLoad` no loading state (CODE-004).
- **D.** Onboarding length (1400-line editor region :996-1423) - unverified.
- **E.** Unverified visually. **F.** Photo upload 8 MB limit server-side (app.ts:315). **G.** Age computed server-side from DOB.
- **H.** Add `next=/dating`; split ProfileEditor. Medium.

# 3. Social

### `/home`, `/feed`
- **A.** page.tsx:178-193 (S) -> experience.tsx:565-611. Roles ANY. Purpose: personal feed.
- **B.** `HomeStories`, `HomeForYou` (`onboarding/home-for-you.tsx`), `PostPrompt` composer shortcuts (creator vs subscriber targets), `HomeExtras`, feed with cursor paging, like/bookmark/comment/report/delete/edit, 18+ opt-in reload.
- **C.** Not observed. Loading skeleton present (:587), empty state present (:588-599), error banner + retry (:541).
- **D.** Non-creators clicking "Photo/video" go to `/creator/settings` (become creator) - may surprise users (unverified).
- **E.** Unverified visually.
- **F.** Sequential me -> creators -> feed (CODE-009).
- **G.** `feed` requires user server-side (route.ts:155-156).
- **H.** Parallelize/remove creators fetch. Low.

### `/bookmarks`
- **A.** experience.tsx:612, `pages/bookmarks-page.tsx`. S.
- **B.** `feed?bookmarks=true`; empty state "Nothing saved yet" (:592).
- **D.** Two "saved" concepts: `/bookmarks` (posts) and `/saved` (events/venues) - confusing.
- **E.** Unverified visually. **H.** Merge into one Saved area. Medium.

### `/notifications`
- **A.** experience.tsx:630, `pages/notifications-page.tsx`. S.
- **B.** List, mark read (`notifications/read`), 7s polling (:203-226).
- **C.** Polling regardless of visibility (CODE-019). **D/E.** Unverified.
- **G.** Scoped to `userId` (route.ts:188-196). **H.** Pause polling when hidden. Low.

### `/saved`
- **A.** `social.tsx:194 Saved`. S. Purpose: saved items.
- **B.** `useApi("saved")` with loading/error. **D.** See `/bookmarks`. **E.** Unverified visually. **H.** Merge.

### `/groups`, `/networking`, `/communities/new`
- **A.** `communities.tsx:846, :883, :239`. S.
- **B.** My groups list; networking directory; create community form (name, description, category, kind, visibility, city).
- **C–F.** Not observed / unverified. **G.** Server enforces. **H.** Fine.

### `/creator/dashboard`, `/creator/subscribers`, `/creator/earnings`, `/creator/analytics`
- **A.** page.tsx creatorRoutes (S, CREATOR/ADMIN else -> `/creator/settings`) -> `account/pages.tsx:251 StudioHead`, `:276 StudioDashboard`. API `dashboard` (`requireCreator`).
- **B.** One dashboard DTO rendered with route-specific sections.
- **C.** Earnings are sandbox numbers; combined with CODE-001 they can include self-confirmed payments.
- **D.** Labelling of sandbox vs real money (unverified).
- **E.** Unverified visually. **F.** One DTO for all tabs (over-fetch, acceptable).
- **G.** Server role check. **H.** Label sandbox clearly. Low.

### `/creator/posts`, `/creator/posts/new`
- **A.** experience.tsx:149, :617; `workspace-forms.tsx:16 Composer`. S CREATOR.
- **B.** Composer: body, visibility, media upload (`uploads` purpose post), explicit flag, publish/draft; edit existing posts (`editing` panel :618-623, plain "Close editor" button).
- **C.** Not observed.
- **D.** Edit panel appended at bottom of feed (:618) rather than modal/inline - unverified UX.
- **E.** Unverified visually. **G.** `requireCreator` + `requireProductionCreatorApproval`. **H.** Inline edit. Low.

### `/creator/settings`
- **A.** `account/pages.tsx:372 StudioSettings`, `workspace-forms.tsx:266 CreatorSettings`. S ANY (non-creators apply here).
- **B.** Creator profile (`creator/profile`), cover upload, price, verification request (`creator/verification`).
- **C–F.** Unverified. **G.** Server checks. **H.** Fine.

### `/go-together` (Hub)
- See Events/party.

# 4. Dating (`/dating/*`, dating-app.tsx)

Common: server only checks sign-in (`app/dating/[[...slug]]/page.tsx:6-8`); dating eligibility/enrolment enforced by Fastify. `useLoad` lacks loading (CODE-004); API parse (CODE-005).

### `/dating/discover`
- **A.** `Discover` :401-549, `SwipeDeck` (`dating/swipe-deck.tsx`). Purpose: swipe.
- **B.** Like/pass/interest (`POST /discovery/:id/:kind`, optional target prompt/photo), rewind (`POST /discovery/rewind`), match modal (:550), `busy` guard prevents double submits (:413).
- **C.** No loading state; empty vs loading indistinguishable (CODE-004).
- **D.** Unverified.
- **E.** Unverified visually.
- **F.** Server loads all candidates per call (CODE-008).
- **G.** Coarse distance (`features.ts coarseDistance`), `hide_distance` respected.
- **H.** Fix CODE-004/008. Medium.

### `/dating/people/:id`
- **A.** `Person` :599. **B.** `GET /discovery/:id` (eligibility enforced). **C.** 404 shown as raw error text. **E.** Unverified visually. **G.** Only eligible profiles returned (app.ts:727-731). **H.** Friendly unavailable state.

### `/dating/likes`
- **A.** `Likes` :617-685, `Pager` :686. **B.** Tabs received/sent, offset paging. **C.** No loading. **D.** Received likes visibility may be plan-gated (not verified). **E.** Unverified. **H.** Skeletons.

### `/dating/matches`, `/dating/messages` (list)
- **A.** `Connections` :714-771. **B.** `GET /matches`; expiry state (72h, extend once). **C.** No loading. **E.** Unverified. **G.** Scoped by user. **H.** Show expiry countdown clearly (unverified).

### `/dating/messages/:id`
- See Messaging.

### `/dating/profile`, `/dating/profile/edit`
- **A.** `OwnProfile` :948, `ProfileEditor` :996-1423. **B.** Photos upload/delete/reorder, prompts, intention, gender identity, orientation visibility, location consent, save (busy-guarded :1400).
- **C.** Not observed. **D.** Very long single form (unverified). **E.** Unverified visually.
- **F.** Giant component (CODE-018). **G.** Photo moderation status shown to owner only (app.ts:430).
- **H.** Split into steps. Medium.

### `/dating/preferences`
- **A.** `Preferences` :1424-1508. **B.** Age/distance/intention filters, only-matching toggle -> `PATCH /profile/preferences`. **C–F.** Unverified. **H.** Fine.

### `/dating/safety`
- **A.** `Safety` :1777-1910; `?user=` preselects target. **B.** Report (categories `REPORT_CATEGORIES`), block/unblock, photo verification (`POST /verification/photo`), safety tips.
- **C.** `?user=undefined` possible from Chat (CODE-007).
- **E.** Unverified visually. **G.** Report/block server-scoped. **H.** Fix CODE-007.

### `/dating/notifications`
- **A.** `Notifications` :1595-1641. **B.** List + `PATCH /notifications/:id/read`. **G.** Scoped by `user_id` (app.ts:1288). **H.** Fine.

### `/dating/admin`
- **A.** `Admin` :2056-2210, `PhotoReview` :1966. Admin host only (proxy). DATING-ADMIN.
- **B.** Stats, user search, user status change, photo moderation, verification review, reports.
- **C.** Pre-role-check fetch, per-keystroke refetch, legacy "PAIRLY" heading (CODE-006).
- **E.** Unverified visually. **G.** Server role checks (app.ts:1442 etc.). Also duplicated by console `/admin/dating` (`console.tsx:68`).
- **H.** Fold into main admin console. Medium.

### `/dating/*` fallback
- **A.** :230-239. SPA "This page wandered off." (HTTP 200). **H.** Acceptable for SPA; noindex already via auth.

# 5. Messaging

### `/messages`, `/creator/messages`
- **A.** experience.tsx:631 -> `pages/messages-page.tsx` (242 lines). S.
- **B.** Conversation list, thread (`GET conversations/:id`, cursor paging), send text/media (`POST conversations/:id/messages`, media must be own unattached `message` media, route.ts:1058-1070), mark read, 7s polling.
- **C.** Polling (CODE-019). Inputs: 3 controls, 2 `<label>` + aria-labels (messages-page.tsx) - check the remaining one visually.
- **D.** Unverified. **E.** Unverified visually.
- **G.** Participant checks (queries.ts:335; route.ts:1014-1022); recipient `allowMessages` respected.
- **H.** Realtime transport. Medium.

### `/chats`, `/chats/[id]`
- **A.** `social.tsx:249 Chats`, `soc-chat.tsx ChatPanel`. S.
- **B.** Community/outing/group chats; leave chat (`social.ts:423,468`).
- **C–F.** Unverified. **G.** Participant (`p`) lookup before update (`social.ts:457-468`).
- **H.** Two separate messaging UIs (`/messages` vs `/chats`) plus dating chat - unify inbox. High complexity.

### `/dating/messages/:id`
- **A.** `Chat` :772-923, `Confirm` :924. S; Fastify `member()`.
- **B.** Message list (limit 20 + older paging), send with `clientId` idempotency, typing indicator via WS, read receipts, unmatch confirm, safety link.
- **C.** Header depends on first 50 matches (CODE-007). Messages ordering/replay idempotent server-side (app.ts:1058-1083) - good.
- **E.** Unverified visually. **G.** Blocks/suspension enforced by `member()`.
- **H.** Fix CODE-007.

# 6. Events / party

### `/events/new`
- **A.** `ev-form.tsx:376 EventCreate`, `EventForm` :145 (413-line file). S.
- **B.** 25 labelled fields: title, description, dates, recurrence, venue/city, organizer (existing or new), artists, price min/max, visibility, capacity/approval; POST `events`.
- **C.** Server validates end>start, price range, start not in past (events.ts:403-467). Client mirrors? not verified.
- **D.** Long form, unverified. **E.** Unverified visually. **G.** Organizer ownership enforced (events.ts:413). **H.** Stepper. Medium.

### `/events/tickets`
- **A.** `ev-tickets.tsx:11 MyTickets`. C only (CODE-013). **B.** QR codes (`QrCode` ev-common.tsx:314), `tickets` API. **G.** API scoped. **H.** Server-guard + noindex.

### `/events/calendar`
- **A.** `ev-tickets.tsx:64`. C. **B.** Calendar of RSVPs/events. **H.** As above.

### `/events/[slug]/manage`
- **A.** `ev-manage.tsx:18-232`. S sign-in; manager check in API.
- **B.** RSVP list approve/decline, invites by username, invite link, cancel (native confirm :102), edit.
- **C.** Non-manager sees API 403 rendered via ErrorBox (fine).
- **D.** Native confirm (CODE-010). **E.** Unverified visually. **G.** `requireManager` (events.ts:646). **H.** Fine.

### `/events/[slug]/check-in`
- **A.** `ev-manage.tsx:233-340`. S + API manager.
- **B.** Code input / scan payload, result states (not going, already checked in).
- **E.** Unverified visually (mobile door use - priority for browser agent). **G.** OK. **H.** Camera scan (Permissions-Policy currently `camera=()` in next.config.ts would block it). Medium.

### `/organizers/[slug]/dashboard`
- **A.** `ev-manage.tsx:341-450`. C only; API owner check (events.ts:793).
- **B.** Organizer events (take 200), edit organizer (`organizers/:slug/update`).
- **F.** Unpaginated 200 events. **H.** Server guard + pagination. Low.

### `/venues/new`, `/venues/favorites`
- **A.** `venues.tsx:603 VenueSubmit` (S), `:573 VenueFavorites` (C).
- **B.** Submission form (labelled) -> `POST venues` (status PENDING_REVIEW, admins notified); favourites list.
- **H.** Server-guard favourites (CODE-013).

### `/go-together`, `/go-together/new`, `/go-together/event/[id]`, `/outings`, `/outings/[id]`, `/go-together/settings`
- **A.** `go-together.tsx` (1232 lines): `Hub` :184, `NewOuting`/`OutingForm` :409-578, `EventCompanions` :851, `OutingDetail` :985, `ProfileSettings`/`ProfileForm` :579-789, `BlockedList` :790. S (go-together/outings are private heads).
- **B.** Tonight feed, people matching (score/reasons), create outing (title, description, startsAt, maxSize, visibility), join/request/invite, host edit/cancel (native confirm :1110), outing chat, social profile & privacy, block list.
- **C.** Not observed; server rate-limits outing actions (outings.ts:331) and host checks.
- **D.** Native confirm; two profile concepts (social profile here vs `/settings` vs dating profile) - confusing.
- **E.** Unverified visually. **F.** Very large file (CODE-018). **G.** Block handling removes memberships (social.ts:322).
- **H.** Unify profile settings. High.

# 7. Profile
- `/[username]*` - see Public. `/go-together/settings` - see Events. `/dating/profile*` - see Dating.
- **Gap:** Regular (non-creator) users have no public profile page; `/[username]` 404s for them (page.tsx:200-210). Feature decision, not a bug.

# 8. Subscription / payment

### `/subscriptions`
- **A.** `account/pages.tsx:159-250 SubscriptionsPage`. S.
- **B.** List with status/EXPIRED computation (route.ts:198-219), cancel/renew, refund request, transactions.
- **C.** Refund and confirm are buyer-triggered sandbox events (CODE-001).
- **D.** Unverified. **E.** Unverified visually.
- **G.** Scoped to `subscriberId`. **H.** CODE-001. Medium.

### `/dating/plans`, `/dating/checkout`
- **A.** `Plans` :1642-1755, `Checkout` :1756-1776. S.
- **B.** Plan cards; `POST /subscriptions/checkout` -> `location.assign(d.url)` (Stripe), busy-guarded (:1715); checkout return polls plan (`Your plan is ... being checked`).
- **C.** No loading state on plans (CODE-004).
- **G.** Stripe webhook signature verified, app-tag filtered (billing.ts:51). **H.** Fine.

# 9. Settings

### `/settings`
- **A.** `account/pages.tsx:95-158 SettingsPage`, `workspace-forms.tsx:168 SettingsForm`. S.
- **B.** Name, username, avatar upload (own `avatar` media enforced, route.ts:458-465), email notifications, allow messages, private profile; resend verification; link to creator settings.
- **C.** Not observed.
- **D.** No account deletion / export (CODE-002). Settings are scattered across `/settings`, `/go-together/settings`, `/dating/settings`, `/dating/account`, `/creator/settings`.
- **E.** Unverified visually. **G.** Rate limited 100 (route.ts:441). **H.** Settings hub + deletion. Medium.

### `/dating/settings`, `/dating/account`
- **A.** `SettingsPage` :1509-1594, `Account` :1911-1965. S.
- **B.** Dating visibility/notifications, logout (`/auth/logout` then `/login`), delete dating account (`DELETE /account` with confirmation input), link to `/settings` (:1955).
- **G.** Own only. **H.** Merge into central settings.

# 10. Admin (admin host; server role check page.tsx:109-121; APIs role-checked)

Shared: `console.tsx` shell with section tabs, left nav, badges from `console/dashboard` and `admin-v2/overview` (:131-136, errors swallowed to `{}`), theme toggle, mobile menu with `aria-expanded` (:142). Kit gives Loading/Failure(retry)/Empty/ConfirmDialog(reason, type-to-confirm). Non-admins get "Staff only" with HTTP 200 (CODE-021). All entries: E unverified visually; G server-side admin checks present (`requireStaff` / `admin(ctx)` / `requireAdmin`).

| Route | Component | B. Functionality (from code) | C/D/F notes | H |
|---|---|---|---|---|
| `/admin` | `ops.tsx:16 AdminDashboard` | KPIs, queues | Badge fetch errors silently ignored (console.tsx:133-134) | Show degraded state |
| `/admin/users` | `people.tsx:71` | Search, suspend, role change (reason), delete (type DELETE, reason) | Good confirmation pattern | - |
| `/admin/staff` | `people.tsx:97` | Staff list | - | - |
| `/admin/moderation` (`/reports`) | `trust.tsx:22` | Report queue, resolve | - | - |
| `/admin/blocks` | `content.tsx:34` | Blocks list | - | - |
| `/admin/creators` | `content.tsx:7` | Verification approve/reject | - | - |
| `/admin/age` | `trust.tsx:74` | Age checks | - | - |
| `/admin/dating` (`/matches`) | `console.tsx:68 Dating` | Dating overview | Overlaps `/dating/admin` (CODE-006) | Merge |
| `/admin/events` | `listings.tsx:22` | Moderate events | - | - |
| `/admin/venues` | `listings.tsx:73` | Venue status | - | - |
| `/admin/organizers` | `listings.tsx:137` | Organizers | - | - |
| `/admin/nightlife` | `listings.tsx:126` | Nightlife listings | - | - |
| `/admin/categories` | `insights.tsx:149` | Taxonomy edit | - | - |
| `/admin/communities` | `content.tsx:119` | Communities | Old `AdminCommunities` unused (CODE-017) | Remove dead code |
| `/admin/posts` (`/content`) | `content.tsx:52` | Remove/restore posts | - | - |
| `/admin/comments` | `content.tsx:79` | Comments | - | - |
| `/admin/outings` | `content.tsx:97` | Outings | - | - |
| `/admin/sources` `/imports` `/duplicates` `/geo` | `sources.tsx` (635 lines) | Source CRUD, write-only API keys (`hasApiKey`), run jobs, merge duplicates (native confirm :473) | CODE-010 | Kit ConfirmDialog |
| `/admin/jobs` | `ops.tsx:81` | Job runs | - | - |
| `/admin/plans` | `billing.tsx:9` | Plans | - | - |
| `/admin/subscriptions` | `billing.tsx:33` | Subscriptions | - | - |
| `/admin/purchases` (`/payments`, `/transactions`) | `billing.tsx:51` | Purchases | Sandbox data may include self-confirmed payments (CODE-001) | - |
| `/admin/refunds` | `billing.tsx:67` | Refunds | - | - |
| `/admin/revenue` | `billing.tsx:108` | Revenue | Same as purchases | Label sandbox |
| `/admin/payouts` | `trust.tsx AdminPayouts` | Payout review | - | - |
| `/admin/support` | `ops.tsx:104` | Tickets from /contact | - | - |
| `/admin/flags` | `ops.tsx:151` | Feature flags | - | - |
| `/admin/announcements` | `ops.tsx:183` | Site banner | - | - |
| `/admin/integrations` | `ops.tsx:251` | Slack link etc. | - | - |
| `/admin/config` | `insights.tsx:225` | Platform settings (e.g. manual creator approval) | - | - |
| `/admin/incidents` | `ops.tsx:213` | Incidents | - | - |
| `/admin/usage` | `ops.tsx:269` | Usage | - | - |
| `/admin/seo` | `ops.tsx:279` | SEO | Old `AdminSeo` unused | Remove |
| `/admin/analytics` | `insights.tsx:85` | Analytics | - | - |
| `/admin/audit` | `ops.tsx:296` | Audit log | Old `AdminAudit` unused | Remove |
| `/admin/security` | `ops.tsx:296 (security)` | Security events | - | - |
| `/admin/<name in adminModules but not in switch>` | `console.tsx:120` | "Unknown admin screen" | All `adminModules` currently map; guard is fine | - |

# 11. Error / fallback

### Not found (`src/app/not-found.tsx`)
- **A.** All unmatched routes; noindex; canonical null. **B.** Icon, message, buttons. **C.** Discovery soft-404s bypass it (CODE-012). **E.** Unverified visually. **H.** Fine.

### Error boundary (`src/app/error.tsx`)
- **A.** Segment errors. **B.** Retry (`reset`), home link. **C.** Error not reported/digest not shown (CODE-016). **H.** Add Sentry capture.

### Global error (`src/app/global-error.tsx`)
- Captures to Sentry (:12-15), own `<html>`. Fine.

### Admin "Staff only" (page.tsx:113-119)
- HTTP 200 (CODE-021); link back to public site. Fine otherwise.

### Dating fallback (dating-app.tsx:230-239)
- Soft 404 inside SPA; acceptable.

### Loading UI
- No `loading.tsx` anywhere; all routes are `force-dynamic`, so server work (viewer lookup, prefetch, DB profile lookup) blocks first byte with no streamed skeleton. Consider `loading.tsx` for the catch-all. (Performance - verify TTFB in browser audit.)
