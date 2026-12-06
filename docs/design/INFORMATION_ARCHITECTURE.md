# Information architecture (Phase 2, spec 6.1 and 6.2)

Written 2026-12-06 from source (`src/components/social-shell.tsx`, `[[...slug]]/page.tsx`, `src/components/discovery/router.tsx`)
and the audits in `docs/audit/` (FEATURE_INVENTORY, ROUTE_INVENTORY, LIVE_SITE_INSPECTION). Owner decision: **evolve** the
current look; keep the social-style shell, the rose brand, and every route and deep link.

## 1. Current navigation map

| Surface | Breakpoint | Items (in order) |
| --- | --- | --- |
| Top bar, left | all | Brand (to `/home` signed in, `/` signed out), search pill (`/discover/search?q=`). Under 900px the pill becomes a Search icon that expands. |
| Top bar, centre icon tabs | 900px and up | Home `/home`, Events `/events`, Dating `/dating/discover`, Discover places `/discover` (also active for `/venues`, `/nightlife`, `/cities`), Go Together `/go-together` (`/outings`), Communities `/communities` (`/groups`, `/networking`) |
| Top bar, right | all | City selector (600px and up), Menu (drawer, 900px and up only), Create "+" (menu: Post, Story, Event, Outing, Community; signed out opens the sign-up gate), Messages (900px and up; the bottom bar has it below), Notifications bell (all widths), Account menu (profile, settings, theme, legal, log out) or Log in |
| Left sidebar | 1100px and up (drawer below) | Profile or "Create your account", the six tabs, then "See more": Nightlife, Venues, Groups, Messages, Saved, Videos, Creators (`/explore`), Notifications, Settings & privacy. Shortcuts: Creator studio / Become a creator, Dating membership, Safety center. Footer: popular "things to do" cities, legal links |
| Right rail | 1260px and up | Upcoming events, communities, contacts |
| Bottom tab bar | under 900px | Home, Events, Dating, Messages (unread badge), Menu (drawer; Go Together and everything else live there). The bell with its unread badge is in the header at every width. (Wave 2, 2026-12-06) |
| Public SEO pages | all | `/about`, `/terms`, `/privacy`, `/contact`, `/impressum` and `/things-to-do/**` now use `PublicHeader` (same brand, search, round buttons, Log in), server-rendered. No bottom bar: they are entry pages, not app pages. |
| Admin | admin host | Separate console (`components/admin/console.tsx`); out of scope here. |

Observations
- "Where am I": the active tab is underlined (desktop) or tinted (bottom bar), and every app page now has a specific `<title>` (LIVE-007).
- Messages is a first-class destination but has no tab on mobile (it is in the top bar, hidden under 380px). Notifications is in the bottom bar but hidden from the top bar under 900px: consistent.
- Two discovery entry points (Discover places vs Events) overlap in content. Both are kept; Discover is the "browse everything" hub.
- Dating is a separate module (`/dating/*`) with its own internal nav; the shell links into it.

## 2. Proposed navigation (built on existing features only)

No new sections. Changes are ordering, naming and placement:

1. **Desktop tabs (unchanged order):** Home, Events, Discover, Dating, Go Together, Communities. Rename the tooltip "Discover places" to "Discover" (it covers events, venues, nightlife, cities).
2. **Mobile bottom bar:** Home, Events, Dating, Messages, Menu. Move "Together" into the drawer and "Alerts" to a bell in the top bar (with badge), so Messages, which has unread counts and is used daily, gets a thumb-reach slot. *Needs owner sign-off (question 1).*
3. **Top bar on mobile:** brand mark, Search, Create "+", Messages or Bell, Account. All 44px with 4px gaps (done in Phase 3, LIVE-003/014).
4. **Profile:** stays in the account menu and the first sidebar row (matches the familiar model; no extra tab).
5. **Public pages:** one `PublicHeader` (done). Its "Log in" leads to `/login?next=` in Phase 4.
6. **Deep links:** none removed. `/groups`, `/networking`, `/outings` keep resolving and highlighting their parent tab.

## 3. User journeys (spec 6.2)

Legend: **Supported**, **Partial** (works with gaps), **Missing** (opportunity, not built). API names are from FEATURE_INVENTORY.

| # | Journey | Status | Entry point | Steps | Success / failure and recovery | Friction and opportunities |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | First-time visitor | Supported | `/`, `/things-to-do/<city>`, shared event links, search engines | Land, browse events/places without an account, try to act (RSVP, save, follow) and get the sign-up gate | Success: browses and sees value. Failure: empty city (no local events) shows the worldwide list with a city prompt | Gate bar, slide-in and the bottom bar stacked up to about 25% of a phone screen (LIVE-013, now 13% on event pages). City choice is buried in the top bar on phones (drawer only under 600px). |
| 2 | New registration | Supported | Gate modal, `/register`, top-bar Log in | Email, 6-digit code (`auth/code/request`, `verify`) or OAuth/WorkOS, then `/welcome` (username, 18+ confirmation, `auth/oauth/complete`) | Failure: wrong/expired code shows an inline error and resend | Two systems (social and dating profiles) mean dating needs its own onboarding later. |
| 3 | Returning user | Supported | `/login`, saved session cookie | Code or OAuth, then back to `next` or `/home` | Failure: expired session returns to `/login?next=` | No "remember this device" copy; fine. |
| 4 | Profile completion | Partial | `/welcome`, account menu, Settings | Social: username, avatar, bio in Settings. Dating: photos, prompts, preferences inside `/dating` | Success: profile visible. No completeness meter in the main app | Add a progress card on `/home` (Phase 4). |
| 5 | Discovering other users | Partial | `/dating/discover`, `/communities`, `/go-together`, event "people going" | Dating: swipe deck (`GET /discovery`). Social: members of communities and events | Failure: empty deck shows "no one new nearby" | No social "people you may know"; out of scope unless the owner wants it. |
| 6 | Expressing interest | Supported | Dating deck, social likes | Like/pass (`POST /discovery/:id/like`), post likes and comments | Error toast on failure (dating) | Social like failures are silent in places (Phase 4: use Toast). |
| 7 | Receiving a match | Supported (dating) | Dating notification, Matches view | Mutual like creates a match; notification in the dating feed | | Two notification feeds (main and dating): the shell bell does not show dating matches. Opportunity: merge counts. |
| 8 | Starting a conversation | Supported | Match card, profile "Message", event people | Dating: websocket chat. Social: `/messages` (polling) | Failure: send error inline | Two inboxes (social and dating). Make the shell Messages show both or link clearly. |
| 9 | Social features | Supported | `/home` feed, communities, stories, go-together | Post, story, comment, join community, create outing | | Create menu is the single entry for all creation (good). |
| 10 | Discovering events | Supported | `/events`, `/discover`, `/nightlife`, `/things-to-do/*` | Pick city, filter (date, genre, type), open event, RSVP / save / add to calendar | Failure: no results suggests widening dates/city | Tabs and filter row clipped at 320px (LIVE-002, fixed). |
| 11 | Managing a profile | Supported | Account menu, `/settings` | Edit fields, privacy, theme (account menu and drawer) | | Theme toggle is not on `/settings` itself (owned by the settings agent; handoff noted). |
| 12 | Managing subscriptions | Partial | `/subscriptions`, `/dating/plans` | Creator memberships (sandbox only) and dating plans (Stripe live) | | Two billing surfaces; creator payments not live. |
| 13 | Reporting | Supported | "..." menus on posts, profiles, events; dating profile | `reports` / `reports-v2`, dating `/users/:id/report` | Confirmation message after submit | Two moderation queues (admin concern). |
| 14 | Blocking | Supported | Profile menu, dating | `H/social.ts` blocks, dating block | | Blocks are not shared between social and dating: a user blocked in one can still reach you in the other. Owner question 3. |
| 15 | Deleting an account | Partial / Missing (main) | Dating settings only | Dating: `DELETE /account`. Main app: admin only | | Users cannot delete their main account themselves (GDPR risk). Being handled by the account agent. |

API dependencies per journey are in `docs/audit/FEATURE_INVENTORY.md` (rows of the same name).
