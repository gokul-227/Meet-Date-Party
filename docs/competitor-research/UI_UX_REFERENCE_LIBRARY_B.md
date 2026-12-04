# UI/UX Reference Library B: events, nightlife, venues (signed-in pass, 2026-12-04)

These specs describe **layout and behaviour only**, re-expressed in our own terms. Use original branding: our own type, colour tokens (`mdp-*`), icons and copy. Do not copy competitor assets, fonts, logos or wording.
Evidence (git-ignored): `.local/research-evidence/signed-in/` holds the a11y snapshots (`*.txt`) and screenshots.
Observed: RA events listing, Date and Genre filters, two event pages (door-only and with tickets), and a club page; Eventbrite home and discovery; Luma home and Discover; Meetup home (behind a modal); Google Maps results and place panel; DICE login wall.
Not observed: DICE signed-in pages, Eventbrite event/orders/create, Meetup groups/RSVP, Luma event/create, RA artist page, Fever, Timeleft, LinkedIn surfaces. These are limited by DICE being logged out, by blocking modals, and by sharing the browser with another agent.

---

## S1. City events listing (pattern source: RA /events)
Desktop at 1280px or wider: content column max about 1200px, centred.
1. **City header band** (light surface, ~200px): a 64px circular city badge, the city name in a display face (~96px, condensed) and a chevron button that opens CitySelector. Right-aligned: a 56px round icon button linking to **Saved**, with a badge for the saved count.
2. **Sticky control bar** (dark surface, 64px, `position: sticky; top: 0`):
   - Left: text tabs `All · For you · New · Picks`. The active tab has a 2px accent underline. Tabs are mutually exclusive feeds, not filters.
   - Right: pill buttons `Distance · Date · Genre · Type` (40px tall, 1px outline). A pill becomes filled when its filter is active and shows a count ("Genre · 2").
3. **Result count line** in mono/small muted text: "1,842 upcoming events". It updates with filters.
4. **Popular rail:** section heading with an accent glyph and a right-aligned secondary CTA ("Submit event" for organisers). Four cards on desktop and a horizontal scroll-snap on mobile.
   - **Card:** 2:3 poster image (lazy, blurred placeholder). Meta row: `SAT, 5 DEC` (caps, small, letter-spaced) with a bookmark toggle on the right. Title (2 lines max). `📍 Venue` link. `👤 1.1K` interested count.
5. **Day-grouped list:** sticky day headers (`FRI, 4 DEC`). Rows are 96px with a thumbnail, or text-only:
   - Title, with bookmark on the right.
   - Lineup as a single muted line, ellipsised at 2 lines.
   - Meta row: venue link · `🎟 Tickets` deep link (only when we sell or link tickets) · interested count.
   - Optional **"Pick" badge plus a 1–2 sentence editor blurb** under the meta row.
6. **Pagination:** a "Load more" button (keeps URLs shareable and the footer reachable), not infinite scroll.
7. **Footer modules:** "Popular news" as a numbered list (1–6).
- **Mobile at 390px:** the header shrinks to 48px city text. The control bar becomes a horizontally scrollable tab row plus a second row with a single "Filters (n)" button that opens a bottom sheet, with Date and Genre as sections. Cards in the list become full-width rows.
- **Loading:** skeleton cards (2:3 blocks) and 6 skeleton rows. **Empty:** "No events match these filters" with buttons to Reset filters and to Expand the date range.

## S2. Date range filter (RA)
- Popover anchored under the Date pill, ~640px wide, holding **two months side by side** (prev/next arrows). Click a start day, then an end day, and the range is highlighted.
- Sticky footer: `Reset` (ghost; disabled when there is no selection) and a primary `Show N results` button. **N is a live count**, debounced at 250ms.
- Add our own **preset chips** above the calendar: Tonight, Tomorrow, This weekend, Next 7 days. Eventbrite's tab presets show that people expect them. On mobile this becomes a bottom sheet with one month and swipe.

## S3. Faceted list drawer (RA Genre)
- **Right drawer** (420px desktop, full-screen sheet on mobile) with a scrim and a close X in the top right.
- Content: a small label ("Genre"), then a large search input ("Search genres"). Header row: `All genres (70)` on the left and `Upcoming events` on the right.
- Each option is a row with the name on the left in a large display face and the **upcoming-count right-aligned** in mono. Multi-select uses a check indicator. Zero-count options are greyed and sorted last.
- Sticky footer: `Reset` and `Show N results`.
- Reuse the same component for Event type, Communities categories and Venue types.

## S4. Event detail (RA, with Eventbrite and Luma additions)
1. **Hero:** a blurred, darkened version of the event image as the background. Breadcrumb "‹ Events · Berlin". h1 at about 72px desktop and 40px mobile.
2. **Meta grid** of 4 columns (2x2 on mobile). Each cell has a small label above a value:
   - Venue: linked name plus a 2-line address.
   - Date: linked "Fri, 4 Dec 2026" plus "20:00 – 09:00".
   - Organisers: linked list.
   - Interested: a large accent count plus a 48px round bookmark toggle. Add our **"Going together" count** here as the differentiator.
3. **Ticket module** (only when tickets exist; anchor `#tickets`):
   - Header "Tickets", with currency and a "price includes fees (?)" tooltip.
   - Tier rows (name, all-in price). States: `upcoming` (greyed, "on sale <time>"), `on sale` (selectable), `sold out` (struck through), `closed`.
   - "Sales close <date time TZ>".
   - Quantity stepper (1–max).
   - Primary "Get tickets". Outbound links get a ↗ icon and an "on <provider>" label.
   - A sold-out state swaps the CTA for "Join waitlist" or "Notify me about resale".
   - A note line covers door-policy caveats ("A ticket doesn't guarantee entry").
4. **Lineup:** stage sub-headings, each with an artist list (links to artist pages). Right-aligned Share row: WhatsApp, copy link and native share.
5. **Details:** genre chips, description (collapsed at 12 lines with "Read more"), Min. age, door and dress-code FAQ as an accordion, "Report / Contact organiser", and "Update this event" (owners only).
6. **Go Out Together block** (our differentiator): placed after the tickets. It shows "N people looking for company" and opt-in avatars only, with CTAs "Find people to go with" and "Start an outing".
7. **Related:** "More at <venue>" (Follow, View venue, 4 upcoming), "More from <organiser>", "Popular in <city>". On mobile there is a **sticky bottom bar** with price-from and Get tickets / Interested.

## S5. Venue / club page (RA club and Maps place panel)
- Header: breadcrumb to the city, h1 name, category chip, a **Follow** button with follower count, and "Never miss an event" microcopy.
- Tabs: `Overview · Upcoming · Past · Photos · Reviews`.
- **Info card**, where each row carries a copy-to-clipboard icon: address (opens Directions), website, hours (or "Hours not listed"), crowd-reported price range, and "open now" state.
- Action row of round icon buttons: Directions, Save, Share, Nearby.
- Upcoming list in S1 row format. **Stats card:** "Events this year: 179" and "Most-booked artists" (5 links).
- Reviews: summary score and count, an "unverified" disclaimer, sort and search.

## S6. Venue search with map (Google Maps)
- Split view: a 400px list panel on the left and the map filling the rest. The panel can be collapsed with a chevron.
- Top of panel: search input, then a chip row (`Open now`, `Rating ≥4`, `Hours…`, `All filters`) and `Sort by`.
- Result row: name, rating and count, category, open/closed state, street, and a one-line descriptor. Hovering a row highlights its pin, and clicking a pin scrolls to its row.
- A **"Search as I move the map"** checkbox in the map corner. Sponsored rows, if we ever add them, must be labelled and carry a "Why this ad?" link.
- Mobile: the map sits on top with a draggable bottom sheet list that has peek, half and full states.

## S7. Discover by category (Luma)
- "Featured in <city>" carousel (cards: date/time, title, venue), with "View all" on the right.
- **Category tile grid:** 4 columns desktop, 2 columns mobile. Each tile has an icon, a name and an "N events" count.
- "Featured calendars / communities" rows with a Follow button.

## S8. My events home (Luma, Meetup)
- h1 "Your events" with an **Upcoming | Past** segmented control.
- Empty state: an illustration, "No upcoming events", "Find something tonight" (primary) and "Host an outing" (secondary).
- Right rail on desktop: a "Going / Saved" mini-list, with the empty copy "Looks like you're free → Find events".

## S9. Card urgency and commerce badges (Eventbrite)
- Badges in the top-left over the image: `Almost full`, `Selling fast`, `Free`, `Sold out`, `Pick`. Show at most one, in priority order Sold out > Almost full > Selling fast > Pick.
- Price line: "Free" or "From €X (incl. fees)".
- Mark promoted items as "Promoted".

---

## Gap list vs current UI (`src/components/discovery/*.tsx`)
| # | Area | Current state | Gap |
|---|---|---|---|
| G1 | `events.tsx`, `nightlife.tsx`, `venues.tsx`, `discover.tsx` | Placeholder components ("This module is being built.") | Need S1, S4, S5, S6 and S7 entirely |
| G2 | Filters | None in the discovery modules | Need sticky control bar, date range with presets, faceted drawer with counts and live "Show N results" (S1–S3) |
| G3 | City | `CitySelector` in `shell-widgets.tsx` (localStorage) | Promote it to the large city header with the chevron; add a saved-shortcut button |
| G4 | Save | `SaveButton` in `soc-ui.tsx` (EVENT/VENUE/COMMUNITY/OUTING) | Needs an inline bookmark-icon variant on cards and a public "Interested" count |
| G5 | Day grouping | None | Sticky date headers in lists |
| G6 | Ticket module | None | Tier list with all-in pricing, sales-close time, sold-out → waitlist/resale states |
| G7 | Lineup and artists | None | Stage-grouped lineup and artist links (routes `artists/*` already exist in the router) |
| G8 | Venue follow and stats | None | Follow plus follower count, stats card, upcoming/past tabs |
| G9 | Map | None | Split list/map with "search as map moves" and a mobile bottom sheet |
| G10 | Go Together entry on events | `EventCompanions` exists at `go-together/event/:id` | Needs embedding as a block on the event page (S4.6), plus a count in the meta grid |
| G11 | Empty and loading | `Skeleton`, `Empty` exist | Need copy-specific empty states (S1, S8) and poster-shaped skeletons |
| G12 | Mobile | Not specified for discovery | Filters bottom sheet, sticky ticket bar, scroll-snap rails |
| G13 | Editorial | None | "Pick" badge with a blurb; a numbered "Popular" list |
| G14 | My events | No Upcoming/Past home | Implement S8 |
| G15 | Category tiles | None | Implement S7 with counts |

## Top 15 concrete UI changes (priority order)
1. Build the **city events listing** (S1) in `events.tsx`: city header, sticky tabs (All / For you / New / Picks) and filter pills.
2. Add **day-grouped rows** that show lineup, venue, tickets and interested count, with "Load more" pagination.
3. Build a reusable **faceted drawer** (search, per-option upcoming counts, Reset, live "Show N results"). Use it for genre, type and category.
4. Build a **date range popover** with two months and preset chips (Tonight / Tomorrow / Weekend / 7 days).
5. Add an **inline bookmark toggle** on every card, and show the public "Interested" count.
6. Build the **event detail hero and 4-cell meta grid** (Venue / Date / Organisers / Interested + Going-together).
7. Build the **ticket module** with tiers, all-in price, "sales close" time, quantity, and sold-out → waitlist/resale states. Show a ↗ marker for outbound tickets.
8. **Embed Go Out Together on the event page:** opt-in companions count, "Find people to go with" and "Start an outing".
9. Add a **sticky mobile action bar** on event pages (price-from + Get tickets / Interested).
10. Build the **venue page** (S5): Follow with follower count, tabs, an info card with copy buttons and "Hours not listed", and a stats card.
11. Add a **venue search split view** with map sync and a mobile draggable bottom sheet (S6).
12. Build **Discover category tiles with counts** and a "Featured in <city>" carousel (S7) in `discover.tsx`.
13. Add a **"Your events" Upcoming | Past** page with friendly empty states (S8).
14. Add **urgency/commerce badges** on cards (Almost full / Selling fast / Free / Sold out / Pick) with a priority rule.
15. Add **editorial "Pick" badges with a short blurb** plus a "Popular in <city>" rail on listing and event pages. Do not block first load with upsell modals (the Meetup anti-pattern).
