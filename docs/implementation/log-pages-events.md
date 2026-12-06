# Wave 2: events and places pages

Owner scope: `/`, `/discover`, `/events` (list, calendar, tickets, new, manage), `/events/[slug]`, `/nightlife`,
`/venues`, `/venues/[slug]`, `/cities`, `/cities/[slug]`, `/things-to-do/**`. Direction: evolve the current look, keep
light and dark, and do not change business logic, data, imports or routes. Nothing is committed.

## Changes

| Issue | Fix | Files |
| --- | --- | --- |
| LIVE-008 avatars at 0 going | The teaser draws one placeholder face per real person (max 6) and none at 0 ("No one yet. Be the first."). The event meta shows "No responses yet". The Go-together block no longer says "0 people are looking". | `auth-gate/teaser.tsx`, `discovery/ev-detail.tsx` |
| LIVE-009 count scope | Each count now says what it covers. Landing: "All N events this week". Discover: "N events · next 30 days in City". Events: "N events · all upcoming in City" (or the chosen date preset). | `onboarding/landing-live.tsx`, `discovery/discover.tsx`, `discovery/ev-discover.tsx` |
| LIVE-011 city chip | `setPageCity()` in `shell-widgets.tsx` sets a display-only override. The event page sets it to the event's city and clears it on unmount; the stored city is never changed. | `discovery/shell-widgets.tsx`, `discovery/ev-detail.tsx` |
| LIVE-012 sign-up popover | The slide-in card is suppressed on detail pages (`/events/x`, `/venues/x`, `/organizers/x`, `/artists/x`, `/cities/x`, `/nightlife/clubs/x`). The slim join bar stays. | `auth-gate/prompts.tsx` |
| LIVE-015 field id/name | `name` attributes were added to every unnamed input/select/textarea in the events and venues screens (list filters, date sheet, venue search, event form, manage, reviews, claims). | `ev-discover`, `venues`, `ev-form`, `ev-manage`, `ev-detail`, `ev-filter-sheet`, `discover` |
| LIVE-018 / CODE-009 | `/venues` list pages 24 at a time behind "Show more places"; the map keeps all markers. Images: 212 to 36 (see PERFORMANCE_AUDIT.md). | `discovery/venues.tsx` |
| CODE-012 soft 404s | `isKnownDiscoveryPath()` whitelists the sub-paths each module renders (discover, cities, events, nightlife, venues, organizers, artists). It is called in both `generateMetadata` and the page, so unknown paths now get a real `notFound()` (404). Verified with curl on dev and prod. | `lib/discovery/known-paths.ts`, `app/[[...slug]]/page.tsx`, `tests/known-paths.test.ts` |
| /discover categories | The 30-tile grid is replaced by ranked rows with proportional bars. Busiest first, "Other" last, empty categories hidden, top 8 shown, "Show all N categories" (with `aria-expanded`) for the rest, and an empty state when none have events. | `discovery/discover.tsx`, `discovery-discover.css` |
| Date/time/location | New `relativeDay()` / `whenText()` helpers. Cards read "Today · 20:00" or "Sat 12 Dec · 20:00" and show "Venue, City". The detail page adds a Today/Tomorrow/weekday pill above the date and puts the time range and time zone on their own line. | `discovery/ev-common.tsx`, `ev-detail.tsx`, `discovery-events.css` |
| Narrow phones | The hero title clamps down to 22px at 320. Long source-credit badges truncate to one line in the hero and in list rows. | `discovery-events.css`, `ev-list.tsx` |
| axe serious | The calendar used `role=grid` without rows (aria-required-children/parent). The grid roles are removed; weekday headers are `aria-hidden`, and day numbers and links stay readable. The "Closed now" badge had 4.47:1 contrast in dark; it now uses `--text-1` on `--danger-soft`. | `ev-tickets.tsx`, `discovery-events.css` |

### LIVE-010 ("Other" is the biggest category): findings

- Locally, 10,678 of 29,120 upcoming events are `other`. Most come from `kulturdaten-berlin` (7,789), then
  `linked-events-helsinki` (1,444) and `opendatahub-events` (613).
- These are library and civic programmes: reading hours, homework help, digital help desks, language cafés, chess
  groups and knitting. Their source tags are clear (`family`, `children`, `recreation`, `information events`,
  `education`, `lectures`, `libraries`, `conversation` ...), but the classifier's rules have no terms for them, and the
  taxonomy has no "family/kids" category.
- Implemented (a safe mapping): `FALLBACK_RULES` in `src/lib/aggregation/classify.ts`. These rules run **only** when
  nothing else matched (title, source categories or description), so they cannot change any existing non-Other
  result. They map library and civic programmes to `community`, games and chess to `social`, and handicrafts and
  homework help to `workshop`. Tests: `tests/classify-fallback.test.ts`.
- Estimated effect, running the classifier over the current Other rows (title + stored tags): Other goes from 10,676 to
  about 4,400 (community +4,970, workshop +850, social +459). This applies on the next import of each event. No database
  backfill was run.
- The remaining Other events are mostly untagged (921 have no tags at all), plus South Tyrol (`opendatahub`) outdoor and
  seasonal events.

## Verification

- `npm run typecheck` passes. `npm run lint` has 0 errors (23 warnings, all from before this wave). `npm test` passes
  (47 files, 558 tests). `npm run build` passes.
- Sweep: `.screenshots/wave2-events/sweep.mjs` (136 screenshots in `.screenshots/wave2-events/`). It covers 13 public
  pages plus 4 signed-in pages (calendar, tickets, new, manage) at 1440/768/390/320 in light and dark.
  - No page-level horizontal overflow on any page (`scrollWidth == clientWidth` everywhere).
  - The script flagged some elements past the edge, but they all sit inside rows that scroll on their own (venue and
    city carousels, crumbs inside the clipped hero), so they are not page overflow.
  - axe (wcag2a/aa) ran at 1440 and 390 in both themes. After the fixes above, a re-run of calendar and venues in both
    themes shows no serious or critical issues on owned pages.
- SEO: the production build keeps the canonical and JSON-LD on `/events/[slug]`. Metadata exports and `SeoSummary`
  are unchanged.
- Dev-server note: during this wave, `next dev` kept recompiling (other agents' edits). `/` reload-looped in dev, so
  timings and the "before/after" comparison use production builds.

## Page completion tracker (spec section 18)

Steps: 1 discovered · 2 functionality understood · 3 issues documented · 4 redesign planned · 5 UI implemented · 6 desktop verified · 7 mobile verified · 8 interactions verified · 9 regression tests · 10 docs updated

| Page | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/` (landing) | x | x | x | x | x | x | x | x | x | x | Count scoped; layout unchanged (already redesigned) |
| `/discover` | x | x | x | x | x | x | x | x | x | x | Category browser; loading/error/empty present |
| `/events` | x | x | x | x | x | x | x | x | x | x | Scoped count, names, card date/location |
| `/events/[slug]` | x | x | x | x | x | x | x | x | x | x | LIVE-008/011/012, date pill, 320 title |
| `/events/calendar` | x | x | x | x | x | x | x | x | x | x | axe ARIA fix |
| `/events/tickets` | x | x | x | - | - | x | x | - | x | x | States verified only; no visual change |
| `/events/new` | x | x | x | - | x | x | x | - | x | x | Field names only |
| `/events/[slug]/manage` | x | x | x | - | x | x | x | - | x | x | Field names; checked as non-owner only |
| `/nightlife` (+ clubs) | x | x | x | - | x | x | x | - | x | x | Clubs list inherits venue pagination |
| `/venues` | x | x | x | x | x | x | x | x | x | x | LIVE-018 pagination, contrast |
| `/venues/[slug]` | x | x | x | - | x | x | x | - | x | x | Field names, contrast |
| `/cities`, `/cities/[slug]` | x | x | x | - | - | x | x | - | x | x | 404 for unknown sub-paths; no visual change |
| `/things-to-do/**` | x | x | x | - | - | x | x | - | x | x | Already has empty states and real 404s; no `loading.tsx` added (it would turn `notFound()` into streamed 200s) |

## QUESTIONS FOR OWNER

1. LIVE-010: should we add a "Family & kids" event category? About 4,400 events tagged `family`/`children` would fit
   it better than "Community". This is a taxonomy change (admin, filters, SEO topics), so it was not done.
2. Should we run a one-off re-classification backfill of existing events with the new fallback rules? Otherwise they
   are reclassified only when each event is re-imported.
3. LIVE-012: the slide-in sign-up card is now off on detail pages and still appears on listings after 3 views. Should
   it go entirely, leaving only the join bar?
4. `/venues` still asks the API for 200 results so the map can show them all. Should the map move to clustered,
   bbox-paged loading (an API change)?

## Owner decisions follow-up (2026-12-06)

1. **Family & kids category + one-time backfill.** `family` ("Family & kids") was added to `EVENT_CATEGORIES`, and a
   family rule is now the first fallback rule in `classify.ts`. `scripts/reclassify-other-events.ts` re-classifies only
   upcoming rows whose category is `other`. It updates only the category, with a `category = 'other'` guard; it never
   sets `adult`; it pages by id. It is idempotent, and `--dry-run` reports without writing. Local run: Other went from
   10,676 to 2,764 (family +4,505, community +2,986, workshop +233, social +188). A second run moves 0.
   Production command: `npx tsx scripts/reclassify-other-events.ts --dry-run`, then the same command without the flag.
2. **"Enjoying the tour?" slide-in removed** from `auth-gate/prompts.tsx`. The slim join bar and the action-triggered
   gates stay. The intent-lib exports are unchanged; `countView` and the slide keys are now unused.
3. **Venues by map area.** The map's debounced (400 ms) `onViewChange` now drives the query. The server uses PostGIS:
   `idsInBox()` in `lib/discovery/geo.ts` filters with `geog && envelope::geography` (the existing `Venue_geog_gist`
   index) plus an exact `ST_Covers` check. A viewport replaces the city filter; viewports wider than 3 degrees fall back
   to the city. Each view loads at most 100 places (the top-rated), and the list pages 24 at a time. The "Search as I
   move the map" toggle is gone. Verified on the production build at 1440/768/390/320 in light and dark: no overflow
   and no axe serious/critical issues.
