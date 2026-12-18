# Meet-Date-Party visual redesign

**Partly complete.** The redesign covers the shared UI and the main page families. Not every interaction and list state has been verified. The page register below distinguishes partial coverage from untouched routes. A successful build alone does not establish visual completion.

## Changes by area

- **Foundations.** Updated the existing light and dark tokens, recalculated the contrast table in [DESIGN_TOKENS.md](design/DESIGN_TOKENS.md), simplified card shadows, and removed obsolete creator, authentication and dialog CSS. Updated action sizes, inputs, filters, menus and loading indicators. White on the primary blue measures 4.82 to 1. The darker blue for links measures 6.34 to 1 on white.
- **Navigation.** Kept the existing 56px shell and active tab indicators. Updated the rail, circular icons and city selector. Create now uses the keyboard-enabled dropdown. Phone events retain the bottom tabs with the RSVP controls above them.
- **Public and account.** Added the product heart mark beside the landing wordmark, moved the sign-in branding ahead of the form on phones, and reduced the headline and card sizes. Updated legal, contact, onboarding, recovery and things-to-do styling through page rules and shared tokens.
- **Member and creator.** Updated the feed composer, post and creator surfaces, profile covers, story creation and viewing, notifications, settings, inbox and conversation controls. Added creator post loading and empty states. Avoided showing empty lists alongside initial load errors on multiple account screens.
- **Discovery.** Simplified search, cities, events, venues, nightlife, community and outing surfaces. Replaced generated gradients with solid fallbacks. Date and facet filters use the shared native dialog. Kept event and venue imagery, links, age gates and safety actions.
- **Dating.** Updated the integrated screens and the separate client bundle. The standalone client keeps its own palette because it builds independently. Added mobile navigation there. Replaced global dialog observers with native dialogs, added close controls and moderation feedback, and added empty states for dating admin lists.
- **Staff.** Updated console tabs, phone navigation, sidebar, filters, forms, tables, pagination surroundings and source panels. Table regions accept keyboard focus for horizontal scrolling. Record details use the shared dialog. Preserved all registered screens, legacy aliases, confirmation steps and role checks.
- **Scope.** No dependency, schema, billing, route handler, SEO metadata, access policy or test changes. No commit, push or deployment. No schema changes recommended. The build regenerated the route references in next-env.d.ts and I restored their original contents.

## Verification

| Check | Result |
| --- | --- |
| `npm run typecheck`, `npm run lint` | Pass (24 lint warnings, no errors) |
| `npm test` with local PostgreSQL and imported cities | 50 files, all pass |
| `npm run build` (default Turbopack build) | Passes |
| Browser review | About 105 screens in light theme at 1440, 768 and 390px, and in dark theme at 1440 and 360px. No script errors, failed requests or sideways scrolling. |

The browser review found and fixed: words splitting one letter per line in narrow boxes, solid dark blocks over photos, a duplicate logo on phone sign-in, the Saved heading below its content, the new post form below the feed, and cut-off event rows.

## Remaining work

- Dialogs, menus and keyboard focus have not been reviewed on every screen.
- The standalone dating client was not opened in a browser.

## Page register

The following status tables mirror the [page ledger](design/PAGE_LEDGER.md). A parameter stands for all values of the same route. Staff short paths inherit the status of the matching admin route. The separate dating client has its own root.
### Public and account

| Screen | Status |
| --- | --- |
| `/` | partly |
| `/about` | partly |
| `/contact` | partly |
| `/impressum` | partly |
| `/privacy` | partly |
| `/terms` | partly |
| `/safety` | partly |
| `/creators` | partly |
| `/login` | partly |
| `/register` | partly |
| `/verify-email` | partly |
| `/complete-profile` | partly |
| `/welcome` | partly |
| `/account/restore` | partly |
| `/:username` | partly |
| `/:username/posts` | partly |
| `/:username/media` | partly |

### Things to do

| Screen | Status |
| --- | --- |
| `/things-to-do` | partly |
| `/things-to-do/:city` | partly |
| `/things-to-do/:city/all/[[...page]]` | partly |
| `/things-to-do/:city/:topic` | partly |
| `/things-to-do/:city/:topic/all/[[...page]]` | partly |
| `/things-to-do/:city/:topic/:when` | partly |

### Member

| Screen | Status |
| --- | --- |
| `/home` | partly |
| `/feed` | partly |
| `/explore` | partly |
| `/notifications` | partly |
| `/messages` | partly |
| `/subscriptions` | partly |
| `/bookmarks` | partly |
| `/settings` | partly |

### Creator

| Screen | Status |
| --- | --- |
| `/creator/dashboard` | partly |
| `/creator/posts` | partly |
| `/creator/posts/new` | partly |
| `/creator/subscribers` | partly |
| `/creator/earnings` | partly |
| `/creator/analytics` | partly |
| `/creator/messages` | partly |
| `/creator/settings` | partly |

### Discovery

| Screen | Status |
| --- | --- |
| `/discover` | partly |
| `/discover/search` | partly |
| `/cities` | partly |
| `/cities/:city` | partly |
| `/events` | partly |
| `/events/new` | partly |
| `/events/calendar` | partly |
| `/events/tickets` | partly |
| `/events/:slug` | partly |
| `/events/:slug/manage` | partly |
| `/events/:slug/check-in` | partly |
| `/organizers` | partly |
| `/organizers/:slug` | partly |
| `/organizers/:slug/dashboard` | partly |
| `/artists` | partly |
| `/artists/:slug` | partly |
| `/nightlife` | partly |
| `/nightlife/clubs` | partly |
| `/nightlife/clubs/:slug` | partly |
| `/venues` | partly |
| `/venues/new` | partly |
| `/venues/favorites` | partly |
| `/venues/:slug` | partly |

### Community and outings

| Screen | Status |
| --- | --- |
| `/communities` | partly |
| `/communities/new` | partly |
| `/communities/:slug` | partly |
| `/groups` | partly |
| `/networking` | partly |
| `/videos` | partly |
| `/saved` | partly |
| `/chats` | partly |
| `/chats/:id` | partly |
| `/go-together` | partly |
| `/go-together/new` | partly |
| `/go-together/settings` | partly |
| `/go-together/event/:id` | partly |
| `/outings` | partly |
| `/outings/:id` | partly |

### Integrated dating

| Screen | Status |
| --- | --- |
| `/dating` | partly |
| `/dating/login` | not touched |
| `/dating/signup` | not touched |
| `/dating/forgot` | not touched |
| `/dating/verify` | not touched |
| `/dating/reset` | not touched |
| `/dating/discover` | partly |
| `/dating/people/:id` | partly |
| `/dating/likes` | partly |
| `/dating/matches` | partly |
| `/dating/messages` | partly |
| `/dating/messages/:id` | partly |
| `/dating/profile` | partly |
| `/dating/profile/edit` | partly |
| `/dating/onboarding` | partly |
| `/dating/preferences` | partly |
| `/dating/settings` | partly |
| `/dating/notifications` | partly |
| `/dating/plans` | partly |
| `/dating/checkout` | partly |
| `/dating/safety` | partly |
| `/dating/account` | partly |
| `/dating/admin` | partly |

### Standalone dating

| Screen | Status |
| --- | --- |
| `/` | partly |
| `/login` | partly |
| `/signup` | partly |
| `/discover` | partly |
| `/people/:id` | partly |
| `/likes` | partly |
| `/matches` | partly |
| `/messages` | partly |
| `/messages/:id` | partly |
| `/profile` | partly |
| `/profile/edit` | partly |
| `/onboarding` | partly |
| `/preferences` | partly |
| `/settings` | partly |
| `/notifications` | partly |
| `/plans` | partly |
| `/checkout` | partly |
| `/safety` | partly |
| `/account` | partly |
| `/admin` | partly |

### Staff host (including legacy aliases)

| Screen | Status |
| --- | --- |
| `/` | partly |
| `/home` | partly |
| `/login` | partly |
| `/admin` | partly |
| `/dating/admin` | partly |
| `/admin/users` | partly |
| `/admin/staff` | partly |
| `/admin/queue` | partly |
| `/admin/moderation` | partly |
| `/admin/blocks` | partly |
| `/admin/creators` | partly |
| `/admin/age` | partly |
| `/admin/dating` | partly |
| `/admin/events` | partly |
| `/admin/venues` | partly |
| `/admin/organizers` | partly |
| `/admin/nightlife` | partly |
| `/admin/categories` | partly |
| `/admin/communities` | partly |
| `/admin/posts` | partly |
| `/admin/comments` | partly |
| `/admin/outings` | partly |
| `/admin/sources` | partly |
| `/admin/imports` | partly |
| `/admin/duplicates` | partly |
| `/admin/geo` | partly |
| `/admin/jobs` | partly |
| `/admin/plans` | partly |
| `/admin/subscriptions` | partly |
| `/admin/purchases` | partly |
| `/admin/refunds` | partly |
| `/admin/revenue` | partly |
| `/admin/payouts` | partly |
| `/admin/support` | partly |
| `/admin/flags` | partly |
| `/admin/announcements` | partly |
| `/admin/integrations` | partly |
| `/admin/config` | partly |
| `/admin/incidents` | partly |
| `/admin/usage` | partly |
| `/admin/seo` | partly |
| `/admin/analytics` | partly |
| `/admin/audit` | partly |
| `/admin/security` | partly |
| `/admin/reports` | partly |
| `/admin/matches` | partly |
| `/admin/payments` | partly |
| `/admin/transactions` | partly |
| `/admin/content` | partly |

### Redirects

| Screen | Status |
| --- | --- |
| `/search` | not touched |
| `/forgot-password` | not touched |
| `/reset-password` | not touched |

### Fallback screens

| Screen | Status |
| --- | --- |
| `not-found` | partly |
| `error` | partly |
| `global-error` | partly |

### Screens within a route

These screens share URLs with the parent page. A row covers the listed views in the same component family.

| Parent | Screens | Status |
| --- | --- | --- |
| Public shell | Sign-up gate, code sign-in, provider choices, email verification, city picker, account and create menus | partly |
| Welcome | City, interests, meeting preferences | partly |
| Home and feed | Story strip, composer, viewer, viewer list, post creation and editing, comments, report, adult opt-in, locked posts, media preview | partly |
| Creator profiles | Posts, media, memberships, tips, paid posts, creator tools, payout and earnings views | partly |
| Creator profiles | Inline sandbox payment confirmation | not touched |
| Search | All, events, places, communities, people, organizers, artists, cities | partly |
| Events | List, grid, calendar, filters, date picker, attendance, tickets, management, check-in | partly |
| Venues and nightlife | Results, map, favorites, venue and club details | partly |
| Communities | Discussion, about, members, events, chat, private group gate | partly |
| Go together | Tonight, weekend, matching people, own outings, companions, outing details | partly |
| Messages and chats | Inbox, conversation, attachments, group chat | partly |
| Notifications | All, unread, dating | partly |
| Settings | Profile, notifications, privacy and safety, blocked people, appearance, sign-in and email, subscriptions, data export and deletion | partly |
| Dating | Enrollment, onboarding, card deck, filters, profile editor, prompts, matches, match dialog, chat, date plans, verification, report and block | partly |
| Dating administration | Member search and moderation, reports, photo and verification queues, subscriptions, audit | partly |
| Staff console | Record details, row actions, bulk selection, confirmation and step-up, Slack linking, imports, failures, duplicate comparisons, city coverage | partly |
