# Nightlife and Music Discovery: Competitor Analysis (Category E)

Research date: 2026-12-04. Method: Chrome DevTools in an isolated browser context (public pages only, no login), WebSearch, WebFetch, app-store listings and official help centres. Evidence screenshots live in `.local/research-evidence/` (git-ignored).

**Confidence legend.** *Verified* means seen directly on a public page in this session. *Partially verified* means it comes from official help or app-store text or reputable secondary sources, without direct UI observation. *Unknown* means not established, so do not treat it as reference behaviour.

**Access note (important).** `ra.co` returned **HTTP 403 with an empty body** to both the isolated Chrome context and WebFetch. This is bot protection. Per policy it was **not** bypassed, so no RA UI was directly observed in this session. RA findings come from the App Store listing for "RA Guide" (id981952703), RA support articles (support.ra.co), `pro.ra.co/ra-tickets`, and general product knowledge, and are graded accordingly. A follow-up pass from a normal, human-operated browser session is recommended (see gaps).

---

## 1. Resident Advisor (RA / RA Guide): detailed study

| Item | Finding |
| --- | --- |
| Product | Resident Advisor (ra.co web, "RA Guide" iOS/Android app, "RA Ticket Scanner" door app, RA Pro promoter back office at pro.ra.co) |
| Category | Electronic music editorial, event listings and primary/resale ticketing |
| Core functionality | City-scoped event guide for electronic and club music. Event pages carry lineup, venue, promoter, ticket tiers and resale. Club, artist, promoter and label profile pages. Editorial (news, features, reviews, the RA Podcast). Primary ticketing for promoters plus fan-to-fan resale at face value. |
| User journey | 1) Choose a city (guide URL pattern `/guide/{country}/{city}`; the format is visible in the public URL, but the page was not rendered). 2) Browse a date-ordered list of events, filterable by date range and, in the app, a For You tab. 3) Open an event: flyer, date and time, venue link, lineup with links to artist pages, promoter, description, ticket widget with tiers. 4) Tap **Interested** to save it and signal intent. 5) Buy a ticket in the app (Apple Pay, add to Wallet). 6) If it is sold out, opt in to a resale notification toggle (email when a ticket is listed for resale). 7) Resell your own ticket if your plans change. 8) Follow artists and clubs to personalise future listings. |
| Navigation and IA | Unverified visually. Known top-level areas: Events (city guide), Music (news, reviews, podcast, mixes), Magazine and features, Clubs, Artists, Tickets, Search, Account. Entities are linked: Event → Venue/Club → Artist → Promoter → Label. |
| UI/UX layout and interactions | Unverified visually this session. Known pattern: a dark, editorial, typography-led design. The event list groups rows by day, with flyer thumbnails, title, venue, lineup snippet and interested count. "Interested" is a lightweight bookmark that also feeds social proof. The ticket window sits inline on the event page with tier states (on sale, sold out, resale). |
| Mobile experience | The RA Guide app is promoted around personalised discovery ("For You", "New events" lists per app-store release notes), following DJs, artists and clubs, an in-app wallet with Apple Wallet export, and resale. *Partially verified* (App Store). |
| Monetization | Booking fees on primary tickets (RA Tickets for promoters, pro.ra.co), resale handling, advertising and partnerships on editorial. *Partially verified.* |
| Unique features | Deep electronic-music entity graph (artists ↔ clubs ↔ promoters ↔ labels). Face-value resale with a sold-out notification toggle (support.ra.co/article/198-ticket-notifications). Editorial credibility. Global city guides. The "Interested" count as social proof. A door-scanning app for promoters. |
| Features to reproduce (independent implementation) | City nightlife guide with day-grouped listings. Genre tags on events, artists and venues. Artist and club profile pages with upcoming and past events. A follow model for artists, venues and promoters. "Interested" and "Going" with aggregate counts (attendee identities hidden unless the user opts in). Sold-out alert and waitlist. Face-value resale (later phase). Promoter accounts with door check-in. |
| Priority | **Critical** (core of the nightlife vertical and "Go Out Together") |
| Research confidence | **Partially verified.** UI not observed because ra.co returned 403. Evidence: https://ra.co/guide/de/berlin (403), https://apps.apple.com/us/app/ra-guide/id981952703, https://support.ra.co/article/198-ticket-notifications, https://pro.ra.co/ra-tickets. No screenshot (blocked). |

### RA sub-areas the owner asked about

| Sub-area | What is known | Confidence |
| --- | --- | --- |
| City guide | Per-city listings (`/guide/{cc}/{city}`), date-ordered, with a city selector. RA also exposes regional and area variants. | URL pattern Verified; contents Unknown this session |
| Event listing | Flyer, title, date and time, venue, lineup (each artist linked), promoter, description, ticket tiers, interested count | Partially verified |
| Club pages | Venue profile with address and map, description, upcoming events, past events, follow | Partially verified (product knowledge; not observed) |
| Artist pages | Bio, upcoming dates (tour list), past events, related content (reviews, podcast), follow | Partially verified |
| Genres | Genre tags used on events and in discovery. **Exact filter UI in the app is unconfirmed.** | Unknown |
| Ticketing | Tiered primary tickets, in-app purchase, Apple Wallet, transfer and resale at face value, sold-out resale notification toggle | Partially verified (App Store + support.ra.co) |
| Interested / attending | "Interested" button exists (App Store release note mentions fixing it, alongside For You and New events lists). Whether individual interested users are publicly listed is **Unknown**. Meet-Date-Party must keep attendee visibility opt-in either way. | Partially verified |

---

## 2. DICE

| Item | Finding |
| --- | --- |
| Product | DICE (dice.fm, "DICE: Live Shows" apps) |
| Category | Mobile-first gig, club and festival ticketing with discovery |
| Core functionality | Curated event discovery, mobile-only tickets (anti-touting), waiting list for sold-out shows, follow artists and venues, friends activity |
| User journey | Install → sign up (phone) → optional Spotify/Apple Music connect → personalised feed by city → event page → buy (all-in price) → ticket lives in app (QR unlocks near show time, *unverified*) → if sold out, join waiting list → returned tickets go to the list first come, first served (2019 report: one-hour claim window, may be outdated) |
| Navigation and IA | App tabs (*partially verified*): discover/feed, search, your tickets, profile. Event pages link to artist and venue pages. |
| UI/UX | Bold, image-led cards, black-and-white branding, all-in pricing shown up front. *Not observed in this session.* |
| Mobile experience | App-centric. Tickets are not printable or emailed, and transfer happens inside the app. |
| Monetization | Booking fees, promoter services, DICE partner tools |
| Unique features | Waiting list with automatic reallocation. Friends see what you saved or bought (via a contacts-based follow request). Event invites from the event page. Music-service connection for recommendations. |
| Features to reproduce | Waiting list with fair queueing and a claim window. A "friends going" signal, opt-in only. Invite-a-friend from the event page. Music-taste import (later phase, optional). |
| Priority | **High** |
| Research confidence | **Partially verified.** Sources: https://apps.apple.com/gb/app/dice-live-shows/id898358948, https://dicefm.zendesk.com/hc/en-gb/articles/22365422759313-Getting-started-with-DICE, https://www.ticketnews.com/2019/09/mobile-ticketing-app-dice-puts-fans-first-with-transparency-waiting-lists/. No screenshot. |

## 3. Songkick

| Item | Finding |
| --- | --- |
| Category | Concert tracking and alerts |
| Core functionality | Track artists (often imported from a music library) and get alerts when they announce shows near your chosen locations. A concert calendar links out to ticket vendors. |
| User journey | Sign up → import or track artists → set metro areas → personalised calendar → tap through to a ticket seller → "I'm going" marks attendance |
| Monetization | Ticket affiliate commissions and artist and promoter tools (*partially verified*) |
| Unique features | Tour-announcement alerts tied to tracked artists and chosen cities |
| Features to reproduce | "Track artist" with a city-scoped announcement alert, an attendance marker, and outbound ticket links with attribution |
| Priority | Medium |
| Confidence | **Partially verified** (product knowledge only. No page observed this session.) Evidence: https://www.songkick.com |

## 4. Bandsintown

| Item | Finding |
| --- | --- |
| Category | Concert discovery, artist-to-fan alerts |
| Core functionality | Follow artists, get notified about local shows. Artists manage tour dates via Bandsintown for Artists. A public developer API for artist events exists (needs an app ID and terms acceptance). |
| User journey | Follow artists or sync library → local feed → RSVP → ticket link out |
| Monetization | Ticket affiliate revenue, artist promotion tools (paid "Bandsintown for Artists" Pro, *partially verified*) |
| Unique features | Artist-maintained tour dates as the source of truth. RSVP counts shown to artists. |
| Features to reproduce | Artist-managed event list (artist or creator profiles can publish dates). RSVP aggregate counts visible to the organiser. |
| Priority | Medium |
| Confidence | **Partially verified.** Evidence: https://www.bandsintown.com, https://help.artists.bandsintown.com (not fetched) |

## 5. EDMtrain

| Item | Finding |
| --- | --- |
| Category | Electronic music event calendar (US-centric, plus some international cities) |
| Core functionality | Location-based EDM event listings by city, with artist tracking and alerts. Simple list UI. A public API is offered for non-commercial use (*partially verified*). |
| Features to reproduce | A lightweight city/date list for electronic events, with artist alerts |
| Priority | Low |
| Confidence | **Unknown / partially verified** (no observation). Evidence: https://edmtrain.com |

## 6. Discotech

| Item | Finding |
| --- | --- |
| Category | Nightclub guest lists, table bookings and tickets (US-heavy: Las Vegas, LA, Miami and others) |
| Core functionality | Venue and event browsing per city, free guest-list sign-up, bottle-service table reservations with deposits, concierge chat |
| User journey | Choose city → tonight's events by club → join guest list (submit party size and gender split, *partially verified*) or request a table → confirmation → entry |
| Monetization | Table-booking commissions, ticket fees, promoter partnerships |
| Unique features | Guest list as a first-class action, plus table minimum-spend transparency |
| Features to reproduce | Guest-list request flow (organiser approves) and table or VIP reservation requests (request-to-book, no payment at MVP) |
| Priority | Medium |
| Confidence | **Partially verified** (product knowledge). Evidence: https://discotech.me |

## 7. Clubbable

| Item | Finding |
| --- | --- |
| Category | Members-style app for London and other luxury clubs: guest lists and tables |
| Core functionality | Request guest-list or table access to upscale venues. Profile-based admission (venues approve). |
| Unique features | Curated, approval-based access, which is a status-driven nightlife model |
| Features to reproduce | Venue-side approval of guest-list requests (shares a mechanism with the Discotech feature) |
| Priority | Low |
| Confidence | **Unknown / partially verified.** Evidence: https://clubbable.com |

## 8. Fever

| Item | Finding |
| --- | --- |
| Category | Experiences and events marketplace (Candlelight concerts, immersive exhibitions, nightlife) |
| Core functionality | Editorially curated city feeds, ticketing for first-party (Fever Originals) and partner experiences, time-slot booking |
| User journey | Choose city → curated categories → experience page (photos, rating, time slots, price) → pick date and slot → pay → QR ticket |
| Monetization | Ticket margin, first-party productions, partner fees |
| Unique features | Owns its own content (Candlelight), user ratings on experiences, and time-slotted inventory |
| Features to reproduce | Time-slot ticket inventory, post-event ratings on experiences, curated city collections |
| Priority | Medium |
| Confidence | **Partially verified** (product knowledge). Evidence: https://feverup.com |

## 9. Shotgun

| Item | Finding |
| --- | --- |
| Category | Electronic and club ticketing and discovery (strong in France, expanding to the EU and US) |
| Core functionality | Event discovery by city, following organisers and artists, ticketing, resale, and social features (friends attending, *partially verified*) |
| Features to reproduce | Organiser follow, a friends-going signal (opt-in), resale |
| Priority | Medium |
| Confidence | **Unknown / partially verified.** Evidence: https://shotgun.live |

---

## Category synthesis for Meet-Date-Party

1. **Entity graph first.** Event ↔ Venue ↔ Artist ↔ Promoter ↔ Genre (RA). Every entity gets a page, a follow action and an upcoming-events list.
2. **Intent signals.** Interested, Going and Waitlist (RA/DICE). Aggregate counts are public. Identities are shown **only** for users who opt in through "Go Out Together".
3. **Sold-out handling.** Waitlist with a claim window (DICE) and a resale notification (RA). Resale itself is a later phase.
4. **Nightlife-specific actions.** Guest list and table request (Discotech, Clubbable), and time slots (Fever).
5. **Ticketing at MVP.** Outbound ticket links with attribution. Native ticketing comes later (Stripe already live per program decisions, but the scope is the architect's decision).
6. **The gap all of them leave.** None of these products helps you find *someone to go with*. RA, DICE and Shotgun show friends or aggregate interest only. This is the differentiator in PART 10.
