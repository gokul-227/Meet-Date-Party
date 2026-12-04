# events-nightlife-venues agent report (Phases 7 and 8)

## Implemented
- **Events API** (`src/lib/discovery/handlers/events.ts`):
  - Listing filters: city slug or lat/lng radius via `idsNear`, multi-category, multi-genre, date presets (upcoming, today, tonight, weekend, this-week, custom) evaluated in the city's timezone, free, priceMax, q, adult opt-in and blocks.
  - Sorting by date, popularity or distance. Date sort uses a keyset cursor; the other sorts use an offset cursor. Each listing returns a `total`.
  - `events/facets` returns category and genre counts for the filter sheet.
  - Detail view:
    - venue, organizer, artists, price and genres
    - attendee counts, plus attendees only when they opted in
    - a count (not a list) of people looking for company
    - a `/go-together?event=<id>` link, the source badge, attribution and the external ticket link
  - Create rules: user submissions publish directly. They go to `PENDING_REVIEW` when the event is 18+, or when a private-party event is PUBLIC; admins are notified. The creator picks an existing organizer or creates one inline, and artists are upserted.
  - Owners, organizer owners and admins can edit and cancel events; cancellation notifies guests. Admins can moderate events, and those actions are audited.
  - Private and unlisted events use a hashed invite-link token (regenerate via `invite-link`) and invites by username. Access is checked on detail, ics, RSVP and manage.
  - RSVP runs in a transaction with a row lock on the event: INTERESTED/GOING, a WAITLIST at capacity with automatic promotion (oldest first) plus a notification, and PENDING_APPROVAL with owner approve/decline. It stores the showAttendance and lookingForCompany flags and gives each RSVP a unique ticket code `MDP-XXXX-XXXX-XXXX`.
  - Other routes: `tickets`, check-in (manager only; one atomic check-in per ticket, a second attempt returns 409), `events/calendar?month=`, `events/:id/ics`, `events/mine`, `events/:id/manage` (registrations, invites, status counts, 14-day chart).
  - Organizers: list, mine, page, dashboard, create and update. Artists: list (by q, city or genre) and page.
  - Nightlife: `events/nightlife-guide` returns events, popular events, clubs, artists and promoters.
- **Venues API** (`handlers/venues.ts`):
  - Listing filters: city, category, open now, price levels, minimum rating, maxKm from the city centre, q, bounding box (for "Search this area"), sort and adult gating.
  - Detail view: hours table and open state, directions (OSM link and `geo:` URI), upcoming events, reviews, favourites, nearby places (`idsNear` within 3 km) and claim state.
  - Submissions are `PENDING_REVIEW` unless the submitter is an admin; the submitter is recorded in an audit row and admins are notified.
  - Other actions:
    - edit by the claimed owner or an admin
    - reviews (1-5, one per user, edit or delete your own, admin removal that is audited and notifies the author, rating recalculated)
    - favourite toggle and list (`SavedItem` VENUE)
    - claim request (audit row plus an admin notification), which admins list, approve or reject
    - admin status moderation
- **Pure libraries:**
  - `events-dates.ts`: timezone presets, month ranges and cursors.
  - `events-rules.ts`: access, submission status, RSVP, approval and promotion rules, RRULE validation and description, ticket codes.
  - `events-qr.ts`: dependency-free QR encoder (byte mode, level M, versions 1-10, mask penalty).
  - `events-ics.ts`: RFC 5545 with line folding.
  - `venues-hours.ts`: evaluator for the common OSM `opening_hours` syntax. Unparseable values return null and the UI shows "Hours unknown".
  - `events-data.ts`: shared DB helpers (blocks in both directions, notifications, cards).
- **UI** (layout follows UI_UX_REFERENCE_LIBRARY_B, with original branding):
  - `/events`: city header, a sticky dark control bar (All / Popular / Free / Near centre tabs plus Date, Genre, Type and More pills with counts), a result-count line, a Popular rail, day-grouped rows with sticky day headers and an Interested toggle, a grid view and Load more.
  - The reusable `FilterSheet` (right drawer on desktop, bottom sheet on mobile) has search, per-option counts and a live "Show N results" button. A date sheet offers the presets.
  - `/events/:slug`:
    - hero with breadcrumb
    - 4-field meta grid: Venue, Date, Organizer, Interested (with the going and looking-for-company counts)
    - Tickets & RSVP section (`#tickets`) with the external ticket link, capacity and waitlist, privacy toggles, QR ticket, .ics download, share and manage links
    - Go out together block, line-up, details, opt-in attendees, directions, "More at venue", and a sticky mobile bar
  - Pages:
    - event pages: `/events/new`, `/events/:slug/manage` (Overview, Guests, Invites, Edit, cancel) and `/events/:slug/check-in` (manual entry, or camera via BarcodeDetector; the button is disabled with a reason when the browser does not support it)
    - account pages: `/events/tickets` (upcoming and past QR tickets) and `/events/calendar` (month grid)
    - `/organizers`, `/organizers/:slug`, `/organizers/:slug/dashboard`, `/artists` and `/artists/:slug`
  - `/venues`: list and map split view. It has a collapsible list panel, quick chips, a "Search as I move the map" checkbox and a "Search this area" button. Hovering a row highlights its pin, and clicking a pin scrolls to the row.
  - `/venues/:slug`: tabs for Overview, Upcoming, Reviews and Nearby. It also has an info card with copy buttons, the hours table or "Hours not listed", a round action row, Save with the saved count, a stats card and a claim form.
  - `/venues/new` has a click-to-pin map, and `/venues/favorites` lists saved places.
  - `/nightlife`: dark guide with Tonight / This weekend / Upcoming tabs, genre chips, a Popular rail, day-grouped listings and side lists of clubs, artists and promoters. `/nightlife/clubs` and `/nightlife/clubs/:slug` reuse the venue search and venue page with dark styling.
  - `map.tsx` is our own pan/zoom map on OSM raster tiles. It loads only the tiles in view, supports drag, wheel and keyboard, and shows "© OpenStreetMap contributors". For production, set `NEXT_PUBLIC_MAP_TILE_URL` to our own tile server or a provider (OSM tile usage policy).

## Files
- Created:
  - libraries: `src/lib/discovery/{events-dates,events-rules,events-qr,events-ics,events-data,venues-hours}.ts`
  - components: `src/components/discovery/{ev-common,ev-list,ev-filter-sheet,ev-discover,ev-detail,ev-form,ev-manage,ev-tickets,ev-people,map}.tsx`
  - tests: `tests/{events-qr,events-rules,venues-hours,events-db}.test.ts`
  - this report
- Modified (all were stubs): `src/lib/discovery/handlers/{events,venues}.ts`, `src/components/discovery/{events,nightlife,venues}.tsx`, `src/app/discovery-events.css`

## Tests
`npx vitest run tests/events-qr.test.ts tests/venues-hours.test.ts tests/events-rules.test.ts tests/events-db.test.ts`: **4 files, 38 tests passed**.
- The QR tests cover the published format and version BCH strings, the HELLO WORLD 1-M Reed-Solomon vector, a placement and mask round trip, and finder, timing and dark-module checks.
- The DB test creates rows with a unique prefix (city, users, events, venues) and deletes them afterwards.

`npx tsc --noEmit` reports 0 errors in my files. ESLint reports 0 errors in my files. The remaining warnings are unused-destructure names and one `window.location` navigation.

## Known gaps
- Facet counts and venue filtering are computed in memory and capped at 5000 events and 1000 venues per query. The popularity sort counts every RSVP row, including canceled ones.
- UNLISTED and PRIVATE events have the same access rules; only the label differs.
- RRULE is stored, validated and displayed, but repeat dates are not created as separate events.
- Venue claim and submission state lives in `AuditLog`; there is no dedicated table (no schema change requested). Admin UI for claims is `GET venues/claims` plus the approve/reject API, and the admin module still needs to show it.
- Tickets are free RSVPs; paid ticketing goes through the external `ticketUrl` link. Camera check-in depends on the browser's BarcodeDetector.
- The Follow button for venues is Save (`SavedItem`). There is no separate follow model.
- Not browser-tested (that is the architect's e2e run). ESLint `set-state-in-effect` is suppressed on the fetch effects, with a comment at each.
