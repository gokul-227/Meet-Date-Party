# Route matrix

Admin paths use the admin host, including root and short aliases. ANY requires membership. UX risks are pending visual review.

| URL | Role | Purpose | Current UX problems | V4 design | Status | Responsive checked | A11y checked | Tests |
|---|---|---|---|---|---|---|---|---|
| `/` | all | Landing and sign-in | Duplicate actions and oversized artwork | Direct discovery links, email sign-in and FAQ | in-progress | seven widths | axe light and dark | landing-v4 passed |
| `/about` | all | About page (shadows catch-all `/about`) | Inconsistent navigation and spacing | Compact public navigation and focused content | todo | no | no | pending |
| `/contact` | all | Contact form -> `POST /api/contact` | Inconsistent navigation and spacing | Compact public navigation and focused content | todo | no | no | pending |
| `/impressum` | all | Legal imprint | Inconsistent navigation and spacing | Compact public navigation and focused content | todo | no | no | pending |
| `/privacy` | all | Privacy policy | Inconsistent navigation and spacing | Compact public navigation and focused content | todo | no | no | pending |
| `/terms` | all | Terms | Inconsistent navigation and spacing | Compact public navigation and focused content | todo | no | no | pending |
| `/creators` | all | Creator directory | Inconsistent navigation and spacing | Compact public navigation and focused content | todo | no | no | pending |
| `/things-to-do` | all | SEO landing index | Inconsistent navigation and spacing | Compact public navigation and focused content | todo | no | no | pending |
| `/things-to-do/[city]` | all | City SEO landing (404 unknown city, landing.tsx:63) | Inconsistent navigation and spacing | Compact public navigation and focused content | todo | no | no | pending |
| `/things-to-do/[city]/[topic]` | all | City x topic SEO landing | Inconsistent navigation and spacing | Compact public navigation and focused content | todo | no | no | pending |
| `/discover` | all | Discovery hub | Narrow mobile search and inconsistent spacing | Full-width mobile search, grouped suggestions | in-progress | empty and fixture results at seven widths | keyboard and header axe only | search, desktop rail and both hub tests passed |
| `/discover/search` | all | Unified search | Inconsistent navigation and spacing | Compact public navigation and focused content | todo | no | no | pending |
| `/cities` | all | City list | Inconsistent navigation and spacing | Compact public navigation and focused content | todo | no | no | pending |
| `/cities/[slug]` | all | City page | Inconsistent navigation and spacing | Compact public navigation and focused content | todo | no | no | pending |
| `/events` | all | Event listing + filters | Inconsistent navigation and spacing | Compact public navigation and focused content | todo | no | no | pending |
| `/events/[slug]` | all | Event detail, RSVP, ICS; removed events 301 to city (page.tsx:126-130) | Inconsistent navigation and spacing | Compact public navigation and focused content | todo | no | no | pending |
| `/events/calendar` | all | Calendar view (see CODE-013) | Inconsistent navigation and spacing | Compact public navigation and focused content | todo | no | no | pending |
| `/organizers` | all | Organizer list | Inconsistent navigation and spacing | Compact public navigation and focused content | todo | no | no | pending |
| `/organizers/[slug]` | all | Organizer profile | Inconsistent navigation and spacing | Compact public navigation and focused content | todo | no | no | pending |
| `/artists` | all | Artist list | Inconsistent navigation and spacing | Compact public navigation and focused content | todo | no | no | pending |
| `/artists/[slug]` | all | Artist profile | Inconsistent navigation and spacing | Compact public navigation and focused content | todo | no | no | pending |
| `/nightlife` | all | Nightlife guide (tabs tonight/weekend/upcoming) | Inconsistent navigation and spacing | Compact public navigation and focused content | todo | no | no | pending |
| `/nightlife/clubs` | all | Clubs & bars search | Inconsistent navigation and spacing | Compact public navigation and focused content | todo | no | no | pending |
| `/nightlife/clubs/[slug]` | all | Club detail | Inconsistent navigation and spacing | Compact public navigation and focused content | todo | no | no | pending |
| `/venues` | all | Venue search + map | Inconsistent navigation and spacing | Compact public navigation and focused content | todo | no | no | pending |
| `/venues/[slug]` | all | Venue detail, reviews, claim | Inconsistent navigation and spacing | Compact public navigation and focused content | todo | no | no | pending |
| `/communities` | all | Community discovery | Inconsistent navigation and spacing | Compact public navigation and focused content | todo | no | no | pending |
| `/communities/[slug]` | all | Community page/discussion/members/events | Inconsistent navigation and spacing | Compact public navigation and focused content | todo | no | no | pending |
| `/videos` | ANY for content | Short videos feed | Action visibility on narrow screens | Contextual shortcuts and mobile tabs | todo | no | no | pending |
| `/[username]` | all | Creator public profile | Inconsistent navigation and spacing | Compact public navigation and focused content | todo | no | no | pending |
| `/[username]/posts` | all | Creator posts tab | Inconsistent navigation and spacing | Compact public navigation and focused content | todo | no | no | pending |
| `/[username]/media` | all | Creator media tab | Inconsistent navigation and spacing | Compact public navigation and focused content | todo | no | no | pending |
| `/robots.txt` | all | SEO/asset endpoints (counted under API too) | Inconsistent navigation and spacing | Compact public navigation and focused content | todo | no | no | pending |
| `/manifest.webmanifest` | all | SEO/asset endpoints (counted under API too) | Inconsistent navigation and spacing | Compact public navigation and focused content | todo | no | no | pending |
| `/sitemap.xml` | all | SEO/asset endpoints (counted under API too) | Inconsistent navigation and spacing | Compact public navigation and focused content | todo | no | no | pending |
| `/sitemaps/sitemap/[file]` | all | SEO/asset endpoints (counted under API too) | Inconsistent navigation and spacing | Compact public navigation and focused content | todo | no | no | pending |
| `/og/[...path]` | all | SEO/asset endpoints (counted under API too) | Inconsistent navigation and spacing | Compact public navigation and focused content | todo | no | no | pending |
| `/covers/[...key]` | all | SEO/asset endpoints (counted under API too) | Inconsistent navigation and spacing | Compact public navigation and focused content | todo | no | no | pending |
| `/<32hex>.txt` | all | SEO/asset endpoints (counted under API too) | Inconsistent navigation and spacing | Compact public navigation and focused content | todo | no | no | pending |
| `/login` | all | Email one-time-code sign-in + OAuth buttons | Oversized artwork and duplicate branding | Compact brand and passwordless form | in-progress | seven widths | axe light and dark | auth-v4 entry and code recovery passed with fixtures, session pending |
| `/register` | all | Same form (code sign-in creates account) | Oversized artwork and duplicate branding | Compact brand and passwordless form | in-progress | seven widths | axe light and dark | auth-v4 entry and code recovery passed with fixtures, session pending |
| `/verify-email` | all | One-button email verification using `?token=` | Inconsistent navigation and spacing | Compact public navigation and focused content | todo | no | no | pending |
| `/complete-profile` | pending account | Name, username and 18+/terms consent | Metadata returned 404 before consent | Compact signup card with explicit consent | in-progress | no | no | Local HTTP and consent API passed, browser pending |
| `/welcome` | ANY | First-run onboarding: city, interests, opt-ins | Automatic city selection, repeated wizard, narrow actions | Optional city with explicit selection and direct return | in-progress | no | no | Destination and preference tests passed, local HTTP save and visibility revocation verified, browser pending |
| `/forgot-password` | all | Legacy; redirect to `/login` | Inconsistent navigation and spacing | Compact public navigation and focused content | todo | no | no | pending |
| `/reset-password` | all | Legacy; redirect to `/login` | Inconsistent navigation and spacing | Compact public navigation and focused content | todo | no | no | pending |
| `/api/auth/oauth/[provider]/start` | all | OAuth / WorkOS sign-in flows | Inconsistent navigation and spacing | Compact public navigation and focused content | todo | no | no | pending |
| `/api/auth/workos/start` | all | OAuth / WorkOS sign-in flows | Inconsistent navigation and spacing | Compact public navigation and focused content | todo | no | no | pending |
| `/api/auth/workos/callback` | all | OAuth / WorkOS sign-in flows | Inconsistent navigation and spacing | Compact public navigation and focused content | todo | no | no | pending |
| `/dating/onboarding` | ANY | Dating profile creation | Loading feedback and contrast | Accessible states and safety actions | todo | no | no | pending |
| `/dating/login` | all | Redirect to shared `/login` | Loading feedback and contrast | Accessible states and safety actions | todo | no | no | pending |
| `/dating/signup` | all | Redirect to shared `/login` | Loading feedback and contrast | Accessible states and safety actions | todo | no | no | pending |
| `/dating/forgot` | all | Redirect to shared `/login` | Loading feedback and contrast | Accessible states and safety actions | todo | no | no | pending |
| `/dating/verify` | all | Redirect to shared `/login` | Loading feedback and contrast | Accessible states and safety actions | todo | no | no | pending |
| `/dating/reset` | all | Redirect to shared `/login` | Loading feedback and contrast | Accessible states and safety actions | todo | no | no | pending |
| `/dating` | ANY | -> `/dating/discover` or `/dating/onboarding`; non-enrolled users see `Enrollment` (DOB) (dating-app.tsx:2292) | Loading feedback and contrast | Accessible states and safety actions | todo | no | no | pending |
| `/home` | ANY | Home feed, stories, for-you, composer prompt | Action visibility on narrow screens | Contextual shortcuts and mobile tabs | todo | no | no | pending |
| `/feed` | ANY | Feed (no stories) | Action visibility on narrow screens | Contextual shortcuts and mobile tabs | todo | no | no | pending |
| `/explore` | ANY | Creator list (identical to `/creators`) | Action visibility on narrow screens | Contextual shortcuts and mobile tabs | todo | no | no | pending |
| `/search` | ANY | Creator list only (no search UI of its own; see CODE-009) | Action visibility on narrow screens | Contextual shortcuts and mobile tabs | todo | no | no | pending |
| `/bookmarks` | ANY | Saved posts | Action visibility on narrow screens | Contextual shortcuts and mobile tabs | todo | no | no | pending |
| `/notifications` | ANY | Notifications (7s polling) | Action visibility on narrow screens | Contextual shortcuts and mobile tabs | todo | no | no | pending |
| `/saved` | ANY | Saved events/venues/etc. | Action visibility on narrow screens | Contextual shortcuts and mobile tabs | todo | no | no | pending |
| `/groups` | ANY | My communities | Action visibility on narrow screens | Contextual shortcuts and mobile tabs | todo | no | no | pending |
| `/networking` | ANY | Professional networking | Action visibility on narrow screens | Contextual shortcuts and mobile tabs | todo | no | no | pending |
| `/communities/new` | ANY | Create community | Action visibility on narrow screens | Contextual shortcuts and mobile tabs | todo | no | no | pending |
| `/creator/dashboard` | CREATOR | Creator studio overview | Action visibility on narrow screens | Contextual shortcuts and mobile tabs | todo | no | no | pending |
| `/creator/posts` | CREATOR | Own posts list | Action visibility on narrow screens | Contextual shortcuts and mobile tabs | todo | no | no | pending |
| `/creator/posts/new` | CREATOR | New post | Action visibility on narrow screens | Contextual shortcuts and mobile tabs | todo | no | no | pending |
| `/creator/subscribers` | CREATOR | Subscribers | Action visibility on narrow screens | Contextual shortcuts and mobile tabs | todo | no | no | pending |
| `/creator/earnings` | CREATOR | Earnings (sandbox) | Action visibility on narrow screens | Contextual shortcuts and mobile tabs | todo | no | no | pending |
| `/creator/analytics` | CREATOR | Analytics | Action visibility on narrow screens | Contextual shortcuts and mobile tabs | todo | no | no | pending |
| `/creator/settings` | ANY | Become-a-creator / creator settings | Action visibility on narrow screens | Contextual shortcuts and mobile tabs | todo | no | no | pending |
| `/go-together` | ANY | Social outings hub (listed under Events too) | Action visibility on narrow screens | Contextual shortcuts and mobile tabs | todo | no | no | pending |
| `/dating/discover` | ANY (enrolled) | Swipe deck, like/pass/interest, rewind | Loading feedback and contrast | Accessible states and safety actions | todo | no | no | pending |
| `/dating/people/:id` | ANY | Single profile view | Loading feedback and contrast | Accessible states and safety actions | todo | no | no | pending |
| `/dating/likes` | ANY | Likes received/sent (tab + offset paging) | Loading feedback and contrast | Accessible states and safety actions | todo | no | no | pending |
| `/dating/matches` | ANY | Matches list | Loading feedback and contrast | Accessible states and safety actions | todo | no | no | pending |
| `/dating/profile` | ANY | Own dating profile | Loading feedback and contrast | Accessible states and safety actions | todo | no | no | pending |
| `/dating/profile/edit` | ANY | Edit profile/photos/prompts | Loading feedback and contrast | Accessible states and safety actions | todo | no | no | pending |
| `/dating/preferences` | ANY | Discovery preferences | Loading feedback and contrast | Accessible states and safety actions | todo | no | no | pending |
| `/dating/safety` | ANY | Block/report/verification/safety tips | Loading feedback and contrast | Accessible states and safety actions | todo | no | no | pending |
| `/dating/notifications` | ANY | Dating notifications | Loading feedback and contrast | Accessible states and safety actions | todo | no | no | pending |
| `/dating/admin` | DATING-ADMIN | Dating ops (verifications, photos, reports, user status) | Loading feedback and contrast | Accessible states and safety actions | todo | no | no | pending |
| `/dating/*` | ANY | SPA 404 (HTTP 200) | Loading feedback and contrast | Accessible states and safety actions | todo | no | no | pending |
| `/messages` | ANY | Direct messages (7s polling) | Action visibility on narrow screens | Contextual shortcuts and mobile tabs | todo | no | no | pending |
| `/creator/messages` | CREATOR | Creator inbox | Action visibility on narrow screens | Contextual shortcuts and mobile tabs | todo | no | no | pending |
| `/chats` | ANY | Group/outing/community chats | Action visibility on narrow screens | Contextual shortcuts and mobile tabs | todo | no | no | pending |
| `/chats/[id]` | participant | Chat thread | Action visibility on narrow screens | Contextual shortcuts and mobile tabs | todo | no | no | pending |
| `/dating/messages` | ANY | Dating conversations | Loading feedback and contrast | Accessible states and safety actions | todo | no | no | pending |
| `/dating/messages/:id` | match participant | Dating chat (WebSocket `/api/dating/v1/ws`) | Loading feedback and contrast | Accessible states and safety actions | todo | no | no | pending |
| `/events/new` | ANY | Create event | Action visibility on narrow screens | Contextual shortcuts and mobile tabs | todo | no | no | pending |
| `/events/tickets` | ANY | My tickets/QR | Action visibility on narrow screens | Contextual shortcuts and mobile tabs | todo | no | no | pending |
| `/events/[slug]/manage` | owner/organizer/ADMIN | Manage RSVPs, invites, cancel | Action visibility on narrow screens | Contextual shortcuts and mobile tabs | todo | no | no | pending |
| `/events/[slug]/check-in` | owner/organizer/ADMIN | Door check-in by ticket code | Action visibility on narrow screens | Contextual shortcuts and mobile tabs | todo | no | no | pending |
| `/organizers/[slug]/dashboard` | organizer owner/ADMIN | Organizer dashboard | Action visibility on narrow screens | Contextual shortcuts and mobile tabs | todo | no | no | pending |
| `/venues/new` | ANY | Submit venue | Action visibility on narrow screens | Contextual shortcuts and mobile tabs | todo | no | no | pending |
| `/venues/favorites` | ANY | Favourite venues | Action visibility on narrow screens | Contextual shortcuts and mobile tabs | todo | no | no | pending |
| `/go-together/new` | ANY | Create outing | Action visibility on narrow screens | Contextual shortcuts and mobile tabs | todo | no | no | pending |
| `/go-together/event/[eventId]` | ANY | Find companions for an event | Action visibility on narrow screens | Contextual shortcuts and mobile tabs | todo | no | no | pending |
| `/outings` | ANY / host | Outing detail, join, chat, cancel | Action visibility on narrow screens | Contextual shortcuts and mobile tabs | todo | no | no | pending |
| `/outings/[id]` | ANY / host | Outing detail, join, chat, cancel | Action visibility on narrow screens | Contextual shortcuts and mobile tabs | todo | no | no | pending |
| `/go-together/settings` | ANY | Social profile & privacy, block list | Action visibility on narrow screens | Contextual shortcuts and mobile tabs | todo | no | no | pending |
| `/subscriptions` | ANY | Creator subscriptions: cancel/renew/refund (sandbox) | Action visibility on narrow screens | Contextual shortcuts and mobile tabs | todo | no | no | pending |
| `/dating/plans` | ANY | Dating plans; `POST /subscriptions/checkout` -> Stripe redirect | Loading feedback and contrast | Accessible states and safety actions | todo | no | no | pending |
| `/dating/checkout` | ANY | Return-from-checkout status page | Loading feedback and contrast | Accessible states and safety actions | todo | no | no | pending |
| `/settings` | ANY | Name, username, avatar, notification/message/privacy toggles, resend verification | Action visibility on narrow screens | Contextual shortcuts and mobile tabs | todo | no | no | pending |
| `/dating/settings` | ANY | Dating settings, logout -> `/login` | Loading feedback and contrast | Accessible states and safety actions | todo | no | no | pending |
| `/dating/account` | ANY | Dating account, delete dating account; links to `/settings` | Loading feedback and contrast | Accessible states and safety actions | todo | no | no | pending |
| `/admin` | ADMIN | Dashboard, queue badges | Dense controls on phones | Grouped rail, responsive table and detail sheet | todo | no | no | pending |
| `/admin/users` | ADMIN | Users: suspend, role, delete | Dense controls on phones | Grouped rail, responsive table and detail sheet | todo | no | no | pending |
| `/admin/staff` | ADMIN | Staff list | Dense controls on phones | Grouped rail, responsive table and detail sheet | todo | no | no | pending |
| `/admin/moderation` | ADMIN | Reports / moderation queue | Dense controls on phones | Grouped rail, responsive table and detail sheet | todo | no | no | pending |
| `/admin/reports` | ADMIN | Reports / moderation queue | Dense controls on phones | Grouped rail, responsive table and detail sheet | todo | no | no | pending |
| `/admin/blocks` | ADMIN | User blocks | Dense controls on phones | Grouped rail, responsive table and detail sheet | todo | no | no | pending |
| `/admin/creators` | ADMIN | Creator verification | Dense controls on phones | Grouped rail, responsive table and detail sheet | todo | no | no | pending |
| `/admin/age` | ADMIN | Age checks | Dense controls on phones | Grouped rail, responsive table and detail sheet | todo | no | no | pending |
| `/admin/dating` | ADMIN | Dating overview | Dense controls on phones | Grouped rail, responsive table and detail sheet | todo | no | no | pending |
| `/admin/matches` | ADMIN | Dating overview | Dense controls on phones | Grouped rail, responsive table and detail sheet | todo | no | no | pending |
| `/admin/events` | ADMIN | Events moderation | Dense controls on phones | Grouped rail, responsive table and detail sheet | todo | no | no | pending |
| `/admin/venues` | ADMIN | Venues | Dense controls on phones | Grouped rail, responsive table and detail sheet | todo | no | no | pending |
| `/admin/organizers` | ADMIN | Organizers | Dense controls on phones | Grouped rail, responsive table and detail sheet | todo | no | no | pending |
| `/admin/nightlife` | ADMIN | Nightlife listings | Dense controls on phones | Grouped rail, responsive table and detail sheet | todo | no | no | pending |
| `/admin/categories` | ADMIN | Taxonomy | Dense controls on phones | Grouped rail, responsive table and detail sheet | todo | no | no | pending |
| `/admin/communities` | ADMIN | Communities | Dense controls on phones | Grouped rail, responsive table and detail sheet | todo | no | no | pending |
| `/admin/posts` | ADMIN | Posts | Dense controls on phones | Grouped rail, responsive table and detail sheet | todo | no | no | pending |
| `/admin/content` | ADMIN | Posts | Dense controls on phones | Grouped rail, responsive table and detail sheet | todo | no | no | pending |
| `/admin/comments` | ADMIN | Comments | Dense controls on phones | Grouped rail, responsive table and detail sheet | todo | no | no | pending |
| `/admin/outings` | ADMIN | Outings | Dense controls on phones | Grouped rail, responsive table and detail sheet | todo | no | no | pending |
| `/admin/sources` | ADMIN | Data sources, import runs, dedup, geo | Dense controls on phones | Grouped rail, responsive table and detail sheet | todo | no | no | pending |
| `/admin/imports` | ADMIN | Data sources, import runs, dedup, geo | Dense controls on phones | Grouped rail, responsive table and detail sheet | todo | no | no | pending |
| `/admin/duplicates` | ADMIN | Data sources, import runs, dedup, geo | Dense controls on phones | Grouped rail, responsive table and detail sheet | todo | no | no | pending |
| `/admin/geo` | ADMIN | Data sources, import runs, dedup, geo | Dense controls on phones | Grouped rail, responsive table and detail sheet | todo | no | no | pending |
| `/admin/jobs` | ADMIN | Background jobs | Dense controls on phones | Grouped rail, responsive table and detail sheet | todo | no | no | pending |
| `/admin/plans` | ADMIN | Plans | Dense controls on phones | Grouped rail, responsive table and detail sheet | todo | no | no | pending |
| `/admin/subscriptions` | ADMIN | Subscriptions | Dense controls on phones | Grouped rail, responsive table and detail sheet | todo | no | no | pending |
| `/admin/purchases` | ADMIN | Purchases | Dense controls on phones | Grouped rail, responsive table and detail sheet | todo | no | no | pending |
| `/admin/payments` | ADMIN | Purchases | Dense controls on phones | Grouped rail, responsive table and detail sheet | todo | no | no | pending |
| `/admin/transactions` | ADMIN | Purchases | Dense controls on phones | Grouped rail, responsive table and detail sheet | todo | no | no | pending |
| `/admin/refunds` | ADMIN | Refunds | Dense controls on phones | Grouped rail, responsive table and detail sheet | todo | no | no | pending |
| `/admin/revenue` | ADMIN | Revenue | Dense controls on phones | Grouped rail, responsive table and detail sheet | todo | no | no | pending |
| `/admin/payouts` | ADMIN | Payouts | Dense controls on phones | Grouped rail, responsive table and detail sheet | todo | no | no | pending |
| `/admin/support` | ADMIN | Support tickets (from /contact) | Dense controls on phones | Grouped rail, responsive table and detail sheet | todo | no | no | pending |
| `/admin/flags` | ADMIN | Feature flags | Dense controls on phones | Grouped rail, responsive table and detail sheet | todo | no | no | pending |
| `/admin/announcements` | ADMIN | Site banner | Dense controls on phones | Grouped rail, responsive table and detail sheet | todo | no | no | pending |
| `/admin/integrations` | ADMIN | Integrations (Slack link) | Dense controls on phones | Grouped rail, responsive table and detail sheet | todo | no | no | pending |
| `/admin/config` | ADMIN | Platform config | Dense controls on phones | Grouped rail, responsive table and detail sheet | todo | no | no | pending |
| `/admin/incidents` | ADMIN | Incidents | Dense controls on phones | Grouped rail, responsive table and detail sheet | todo | no | no | pending |
| `/admin/usage` | ADMIN | Usage | Dense controls on phones | Grouped rail, responsive table and detail sheet | todo | no | no | pending |
| `/admin/seo` | ADMIN | SEO | Dense controls on phones | Grouped rail, responsive table and detail sheet | todo | no | no | pending |
| `/admin/analytics` | ADMIN | Analytics | Dense controls on phones | Grouped rail, responsive table and detail sheet | todo | no | no | pending |
| `/admin/audit` | ADMIN | Audit log | Dense controls on phones | Grouped rail, responsive table and detail sheet | todo | no | no | pending |
| `/admin/security` | ADMIN | Security events | Dense controls on phones | Grouped rail, responsive table and detail sheet | todo | no | no | pending |
| `/admin/<unknown known-module>` | ADMIN | "Unknown admin screen" (only for names in `adminModules` not in switch) | Dense controls on phones | Grouped rail, responsive table and detail sheet | todo | no | no | pending |
| `Not found` | all | 404 page, noindex | Inconsistent navigation and spacing | Compact public navigation and focused content | todo | no | no | pending |
| `Segment error boundary` | all | "We couldn't load this page" + retry (no Sentry capture, CODE-017) | Inconsistent navigation and spacing | Compact public navigation and focused content | todo | no | no | pending |
| `Root error boundary` | all | Captures to Sentry | Inconsistent navigation and spacing | Compact public navigation and focused content | todo | no | no | pending |
| `Admin "Staff only"` | all | Signed-in non-admin on admin route (HTTP 200) | Inconsistent navigation and spacing | Compact public navigation and focused content | todo | no | no | pending |
| `Dating SPA fallback` | all | Soft 404 | Inconsistent navigation and spacing | Compact public navigation and focused content | todo | no | no | pending |
| `/join` | all | join | Inconsistent navigation and spacing | Compact public navigation and focused content | todo | no | no | pending |
| `/ideas` | all | ideas | Inconsistent navigation and spacing | Compact public navigation and focused content | todo | no | no | pending |
| `/pricing` | all | pricing | Inconsistent navigation and spacing | Compact public navigation and focused content | todo | no | no | pending |
| `/things-to-do/[city]/[topic]/[when]` | all | things-to-do · [city] · [topic] · [when] | Inconsistent navigation and spacing | Compact public navigation and focused content | todo | no | no | pending |
| `/things-to-do/[city]/[topic]/all/[[...page]]` | all | things-to-do · [city] · [topic] · all · [[...page]] | Inconsistent navigation and spacing | Compact public navigation and focused content | todo | no | no | pending |
| `/things-to-do/[city]/all/[[...page]]` | all | things-to-do · [city] · all · [[...page]] | Inconsistent navigation and spacing | Compact public navigation and focused content | todo | no | no | pending |
| `/safety` | all | safety | Inconsistent navigation and spacing | Compact public navigation and focused content | todo | no | no | pending |
| `/ideas/[city]` | all | ideas · [city] | Inconsistent navigation and spacing | Compact public navigation and focused content | todo | no | no | pending |
| `/account/restore` | all | account · restore | Inconsistent navigation and spacing | Compact public navigation and focused content | todo | no | no | pending |
| `/invite` | ANY | Invite friends | Action visibility on narrow screens | Contextual shortcuts and mobile tabs | todo | no | no | pending |
| `/cities (loading)` | all | loading | Inconsistent navigation and spacing | Compact public navigation and focused content | todo | no | no | pending |
| `/cities (error)` | all | error | Inconsistent navigation and spacing | Compact public navigation and focused content | todo | no | no | pending |
| `/communities (loading)` | all | loading | Inconsistent navigation and spacing | Compact public navigation and focused content | todo | no | no | pending |
| `/communities (error)` | all | error | Inconsistent navigation and spacing | Compact public navigation and focused content | todo | no | no | pending |
| `/admin/queue` | ADMIN | Review queue | Dense controls | Grouped operations rail | todo | no | no | pending |
| `admin host /login` | staff | Staff sign-in | Host context | Staff identity and compact form | todo | no | no | pending |
| `/api/auth/oauth/[provider]/callback` | all | OAuth return | Recovery | Preserve return destination | todo | no | no | pending |
| `/go-together (guest)` | all | Outings introduction | Trust signals | Consent and join actions | todo | no | no | pending |
