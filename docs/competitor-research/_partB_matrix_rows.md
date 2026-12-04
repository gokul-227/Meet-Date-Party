# Part B rows for the architect to merge (categories E, F, G, H)

Confidence: V = Verified (observed on a public page this session), PV = Partially verified (official docs, app store or secondary sources), U = Unknown.

## Feature matrix and replication matrix rows

| Meet-Date-Party feature | Reference product | Priority | Confidence |
| --- | --- | --- | --- |
| City nightlife guide (day-grouped event list per city) | Resident Advisor | Critical | PV (ra.co 403) |
| Techno and electronic event listings with lineup | Resident Advisor | Critical | PV |
| Artist profile pages (bio, upcoming and past dates, follow) | Resident Advisor, Bandsintown | Critical | PV |
| Club and venue profile pages with upcoming events | Resident Advisor, Google Maps | Critical | PV |
| Genre taxonomy on events, artists and venues, plus genre filter | Resident Advisor | Critical | U (filter UI unconfirmed) |
| Interested / Going with aggregate counts | Resident Advisor, Luma | Critical | PV / V (Luma avatar stack) |
| Follow artists, venues and promoters for personalised listings | RA Guide, DICE | High | PV |
| Sold-out waitlist with fair claim window | DICE, Meetup | High | PV |
| Resale alert / face-value resale | Resident Advisor | Medium (later phase) | PV |
| Outbound ticket links with attribution (MVP ticketing) | Songkick, Bandsintown | High | PV |
| Native ticketing with QR and door check-in | RA Tickets, DICE, Luma | Medium (later phase) | PV |
| Guest-list request with organiser approval | Discotech, Clubbable | Medium | PV |
| Table / VIP request | Discotech | Low | PV |
| Time-slot inventory for experiences | Fever, Viator | Low | PV |
| Artist tour-announcement alerts by city | Songkick, Bandsintown | Medium | PV |
| Friends-going signal (opt-in) | DICE, Shotgun | High | PV |
| Community / group entity with roles | Meetup, Facebook Groups | Critical | V (Meetup) / PV |
| Community categories taxonomy | Meetup | High | V |
| Event filters: date, size, type (in person or online), radius | Meetup | Critical | V |
| RSVP with capacity and auto-promoting waitlist | Meetup | Critical | PV |
| Approval-required RSVP | Luma, Facebook Groups | High | PV |
| Community calendar with subscribe, city subscribe | Luma | High | V |
| Submit event to city or community (curation queue) | Luma | Medium | V |
| Group privacy tiers and join questions | Facebook Groups | High | PV |
| Channels and roles in large communities | Discord, Geneva | Low | PV |
| Paid community membership | Heylo, Meetup+, InterNations | Low | U/PV |
| Algorithmic small-group outings (dinner, drinks, coffee, walk) | Timeleft | Critical | V (landing) / PV (algorithm) |
| Compatibility questionnaire for group matching | Timeleft | High | V |
| Timed venue and group reveal | Timeleft | Medium | V (copy) |
| Ask-to-join open plans ("I'm free now") | Couchsurfing Hangouts | High | PV |
| Post-meet references and "meet again" mutual opt-in | Couchsurfing, Timeleft | High | PV |
| Friends-only intent mode | Bumble For Friends | High | PV |
| Map + list venue search with pan-to-search | Google Maps, Yelp | Critical | PV (consent wall) |
| Place page: hours, open-now, price level, photos, rating | Google Maps, Yelp | Critical | PV |
| Directions handoff to native maps | Google Maps | High | PV |
| Saved lists / favourites | Google Maps, Yelp Collections | High | PV |
| Structured venue attributes as filters | Yelp | Medium | PV |
| Verified-attendee reviews | OpenTable | Medium | PV |
| City "top N" ranking pages | Tripadvisor | Low | PV |
| Reservation slot search (party size, date, time) | OpenTable, TheFork | Low (integration) | PV |
| Professional profile section and "open to" | LinkedIn | High | PV |
| Professional event types (conference, AI gathering, hackathon) | Luma, Devpost | High | V/PV |
| Chapters (global brand → city sub-communities) | Startup Grind, InterNations | Low | PV |
| Looking-for-teammates flag | Devpost | Medium | PV |
| Trending leaderboard | Product Hunt | Low | PV |
| **Go Out Together / Find Someone to Go With** | *No direct equivalent.* Composite of Timeleft + Couchsurfing Hangouts + DICE friends | Critical | Composite |

## User journey notes

### How Timeleft matches strangers (verified copy plus partially verified mechanics)
1. The user signs up and takes a short personality quiz. The landing page shows a 3-step quiz, step 1 being "Your opinions are usually guided by: Logic and facts / Emotions and feelings".
2. The user picks an activity (dinner, drinks, coffee, walk, or women-only dinner), then a city, language and an available date.
3. The system forms groups (dinner about 6, app copy says 4 to 6). It balances personality ("chemistry", energy, mindset), shared interests and age balance, and deliberately ignores profession, nationality and relationship status.
4. Timeleft books the venue and reveals the location and group shortly before the event.
5. Optionally, a "Last Drink" bar unlocks about one hour into dinner (select cities).
6. Afterwards the user gives feedback. Reconnection happens in the app (details unverified).
- **Lessons:** low effort, no browsing of people (which reduces rejection anxiety and superficial selection), and a fixed weekly ritual. The criticism is that the algorithm is opaque. Meet-Date-Party should explain why a match or group was suggested (for example "shared interests: techno, climbing").

### How Couchsurfing Hangouts matches strangers (partially verified)
1. The user posts a Hangout: activity, optional note, flexible location or not. Mobile only.
2. Nearby members see it on a map or list and tap **Ask to Join**.
3. The creator admits people, so the group grows with each admission. Chat follows, then the meet-up.
4. References after the meet-up build reputation.
- **Lessons:** owner-controlled admission, ephemerality and location. The risk is dating misuse and harassment, which needs intent labels, report and block, filters and rate limits.

### Recommended Go Out Together flow (synthesis, independent design)
1. On an event page, the user sees Going (count), "N people looking for company" (count only), and "M open groups".
2. The user opts in with "I'm looking for someone to go with". They set intent (friends, dating or either), group size (1:1 or small group), visibility (everyone, verified only, or same gender only), and an optional note.
3. **Two modes:**
   - **Browse and request** (Couchsurfing model). Compatible opted-in users are ranked by shared interests and preferences. The user sends a request, and the owner accepts.
   - **Auto-group** (Timeleft model). The user joins a pool for the event. Near the event's cut-off, the system forms balanced groups of 3 to 6.
4. On mutual acceptance, a chat opens (event-scoped group chat) with a meeting-point suggestion and a safety check-in.
5. After the event, the user can rate, report, or "meet again" (mutual only).
6. Privacy defaults: off by default, identities shown only to other opted-in users, expires after the event, exact location never shared.

### Nightlife journey (RA-style, partially verified)
City → date (tonight, weekend) → genre → event → lineup and artist → venue → Interested / ticket → (Go Out Together) → post-event.

### Venue journey (Google Maps-style)
Search or chip → map plus list → place card → place page → save, share, directions → upcoming events at the venue → Go Out Together.

## UI/UX notes

- **Luma city page (V):** a day-grouped timeline with time on the left, then title, host and venue, a status pill (Sold Out, Waitlist) and an avatar stack "+N" on the right. Also a city Subscribe CTA, a live local time and a "Submit Event" button. Strong reference for the Meet-Date-Party event list.
- **Meetup find (V):** Events / Groups toggle, a filter row (date, size, type, distance) and a horizontal scroll of category chips. The aggressive sign-in prompt on scroll is an anti-pattern to avoid. Let people browse anonymously (good for SEO).
- **Timeleft landing (V):** a 3-step "How it works", an embedded quiz as the conversion hook, activity cards with a direct Book CTA, an FAQ answering "friends or dating?" up front, and links to safety and community guidelines in the footer.
- **RA (unobserved):** dark editorial aesthetic, flyer-forward cards, lineup as linked artist chips. Treat this as unverified until a manual review.
- **Google Maps (unobserved):** map and list split on desktop, a bottom sheet with snap points on mobile, chips row, "Search this area" on pan.
- **Social proof with privacy:** show avatar stacks only for opted-in public attendees. Otherwise show counts.

## Evidence index
- `.local/research-evidence/meetup_find_berlin.png`: https://www.meetup.com/find/?location=de--Berlin&source=EVENTS
- `.local/research-evidence/luma_berlin.png`: https://luma.com/berlin (contains attendee avatars, local only)
- `.local/research-evidence/timeleft_home.png`: https://timeleft.com/
- Blocked: ra.co (HTTP 403), Google Maps (consent interstitial), help.timeleft.com and support.couchsurfing.org (WebFetch 403. Search snippets used instead).
