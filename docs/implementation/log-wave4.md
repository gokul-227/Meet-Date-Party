# Wave 4: SEO depth, standalone sign-in, /safety, tokens, dialogs, tips flag, one search (2026-12-07)

Owner decisions 1–8 from the wave 3 logs. Nothing is committed.

## Changes

| # | Change | Files |
| --- | --- | --- |
| 1 | **"All events" archives**: `/things-to-do/<city>/all[/<n>]` and `/things-to-do/<city>/<topic>/all[/<n>]`, server-rendered, 100 events per page (same filter as the event sitemap, `upcomingPublicEventWhere`), grouped by day, venue links. Self-canonical on every page, no rel prev/next, `/all/1` → 308 `/all`, out-of-range page → 404, `noindex,follow` under 3 events. CollectionPage + ItemList + Breadcrumb JSON-LD. Compact pager on top, full page list at the bottom (the crawl path). | `src/lib/event-archive.ts`, `src/app/things-to-do/archive.tsx`, `src/app/things-to-do/[city]/all/[[...page]]/page.tsx`, `src/app/things-to-do/[city]/[topic]/all/[[...page]]/page.tsx`, `things-to-do.css` |
| 1 | Links: home (server summary) and `/cities`, `/events` listings link every city's archive; `/things-to-do` lists all archives; city/topic guides and `/cities/<slug>` link their archive; "See all" buttons go to the archive. Archive pages are in the `guides` sitemap. | `seo-summary.tsx`, `things-to-do/page.tsx`, `landing.tsx`, `sitemap-landing.ts` |
| 1 | **Click-depth proof**: `scripts/seo-click-depth.ts` crawls a running app from `/` (signed out) and compares with every sitemap URL. | new script |
| 1 | Search Console queue: Day 4 (archives, hubs, /safety) and `scripts/seo-daily-queue.ts` (read-only, max 10/day, skips URLs already in SEO-DAILY.md). | `docs/ops/SEO-DAILY.md`, new script |
| 2 | `/login`, `/register`, `/verify-email`, `/complete-profile` render without the app shell (no top bar, left menu, bottom bar). Logo link home stays (plus a top logo on phones, where the card comes first). `/account/restore` was already standalone. | `experience.tsx`, `account.css`, `auth.tsx` (Safety in its footer) |
| 3 | `/safety`: static, indexable, metadata + JSON-LD; tips, meeting in person, block, report, 18+ rules, contact@ only. In `LEGAL_LINKS` (all footers + legal nav), the sitemap, the post report dialog, the dating safety page (guide + "How reporting works") and the chat safety note. | `(legal)/safety/page.tsx`, `lib/legal.ts`, `legal-nav.tsx`, `sitemap.ts`, `report-post-dialog.tsx`, `dating-app.tsx`, `soc-chat.tsx` |
| 4 | Tokens `--danger-solid` #b91c1c / `--danger-solid-hover` / `--on-danger` (6.5:1, both themes). `.ui-btn--danger`, dating `.danger` buttons, admin count badge and `acc-danger-btn` use them. | `tokens.css`, `ui.css`, `dating.css`, `discovery-admin.css`, `account-deletion.css` |
| 5 | Destructive `ConfirmDialog` (shared and admin console) starts focus on Cancel. `Modal` now honours `[data-autofocus]` after `showModal()`. | `confirm-dialog.tsx`, `modal.tsx`, `admin/kit.tsx` |
| 6 | `GET /api/tiers` returns `tipsAllowed` (false when the creator has any 18+ post); the tip form is hidden then. POST /tips rejection unchanged. Test added. | `handlers/creator.ts`, `creator-extras.tsx`, `tests/security-fixes.test.ts` |
| 7 | One search: `/search` → 308 `/discover/search` with the query kept (next.config redirects). `/discover/search` is the one page (it already had people with a Creator badge, organizers, artists, cities, and the SearchAction). The social `SearchPage` was removed. | `next.config.ts`, `experience.tsx`, `[[...slug]]/page.tsx`, `creators-page.tsx`, `tests/e2e/browser.spec.ts` |
| 8 | Feed keeps "Load more posts" (no change). | — |

## Verification

typecheck ok · typecheck:dating ok · lint 0 errors (27 old warnings) · test 587/587 (new `tests/event-archive.test.ts`) · test:dating 43/43 · build ok.

Local prod server (`next start`, local DB): `/search?q=jazz&type=events` → 308 `/discover/search?q=jazz&type=events`; `/things-to-do/berlin-de/all/2` 200, title "All events in Berlin (page 2 of 138)", self canonical, index; `/all/1` 308; `/all/999` 404; `/safety` 200.

**Click depth** (`npx tsx scripts/seo-click-depth.ts --base http://127.0.0.1:3123`): events 31,540 indexable, **max depth 3, 0 beyond 3**; guides 802 max 3; cities 176 max 3; pages 12 max 2. Venues: 3,103 of 3,149 are beyond 3 clicks locally, because local Berlin events have no `venueId` (archive rows link venues only when an event has one); communities 3 beyond 3.

Screenshots: `.screenshots/wave4/` (`shots.mjs`): login, safety, berlin-all, restore at 390/1440, light/dark. No app shell on login/restore, no horizontal overflow, axe wcag2a/aa no serious/critical issues.

## QUESTIONS FOR OWNER

1. Venues and communities are not within 3 clicks (see above). Add a "Venues in <city>" archive the same way?
2. Each archive page lists 100 events. Berlin has 138 pages, all linked from page 1. OK, or should a page hold more events?
