# Venue and Location Discovery: Competitor Analysis (Category G)

Research date: 2026-12-04. Same method and confidence legend as NIGHTLIFE_COMPETITOR_ANALYSIS.md.

**Access note.** Google Maps redirected the isolated context to the Google cookie-consent interstitial (consent.google.com). It was not clicked through (no settings changes), so the Maps UI was **not observed** this session. Venue findings rely on official developer docs and well-documented product behaviour, and are graded *Partially verified*.

## 1. Google Maps

| Item | Finding |
| --- | --- |
| Category | Map-based place discovery, navigation and reviews |
| Core functionality | Search ("techno club near me"), map with result pins and a synchronised list panel, place pages (photos, rating, review count, price level, category, opening hours with "Open now" / "Closes soon", popular times, address, website, phone, menu, reservations via partners), directions, save to lists, share, reviews with photos, Q&A |
| User journey | Search or category chip (Restaurants, Bars, Coffee and so on) → results list plus map pins, re-searchable on pan ("Search this area") → place card → place page tabs (Overview, Menu, Reviews, About) → Directions, Save, Share, Call, Reserve |
| Navigation and IA | Left panel (search, results, place detail) on desktop, full-bleed map, category chips across the top. On mobile, a bottom sheet with snap points (peek, half, full). |
| Monetization | Local ads (promoted pins), Google Business Profile ecosystem, Maps Platform APIs (billed per call with a monthly credit) |
| Unique features | Popular times and live busyness, Open-now filter, lists, Local Guides contributor programme |
| Features to reproduce | Map plus list split view with pan-to-search. Place page with hours (open-now computation in the venue's timezone), price level, photos, rating and review count, directions deep link (hand off to the native maps app instead of building routing), save to lists, share. Mobile bottom sheet. |
| Data note | The Places API has restrictive caching and attribution terms. For the zero-budget strategy, prefer OpenStreetMap/Overpass for base POIs and use Google only via official APIs within its terms (architect decision). |
| Priority | **Critical** |
| Confidence | **Partially verified** (consent wall blocked the UI). Evidence: https://www.google.com/maps/search/techno+club/@52.5,13.42,13z (reached consent.google.com), https://developers.google.com/maps/documentation/places/web-service/overview |

## 2. Yelp

| Item | Finding |
| --- | --- |
| Category | Local business reviews and discovery (strong in the US) |
| Core functionality | Search with filters (price $ to $$$$, Open now, distance, features), business pages (photos, star rating, review highlights, hours, amenities attributes), reviews with photos, check-ins, Collections, Elite community, Request-a-Quote, reservations and waitlist (Yelp Guest Manager) |
| UI/UX | List of results with a sticky map on the right (desktop), and an attribute-rich "Amenities and more" section |
| Monetization | Business advertising and Yelp for Business subscriptions |
| Unique features | Review filtering ("recommended" vs not) and structured attributes (good for groups, noise level, dress code) |
| Features to reproduce | Structured venue attributes (noise level, dress code, good for groups, outdoor seating, accessibility) used as filters. Review helpfulness votes. A review-trust pipeline (anti-spam). |
| Priority | Medium |
| Confidence | **Partially verified** (product knowledge, Yelp Fusion API docs). Evidence: https://www.yelp.com, https://docs.developer.yelp.com |

## 3. Tripadvisor

| Item | Finding |
| --- | --- |
| Category | Travel reviews: hotels, restaurants, attractions |
| Core functionality | Ranked "#N of M things to do in City" lists, reviews with traveller type (couples, families, solo), Travelers' Choice awards, forums |
| Features to reproduce | City ranking pages built from rating and volume, and tagging reviews by group type (solo, couple, friends) |
| Priority | Medium |
| Confidence | **Partially verified.** Evidence: https://www.tripadvisor.com |

## 4. Tripadvisor Experiences (Viator)

| Item | Finding |
| --- | --- |
| Category | Bookable tours and activities |
| Core functionality | Experience pages with time-slot availability, free-cancellation badge, duration, meeting point, reviews, instant booking |
| Features to reproduce | Badges for duration, meeting point and cancellation policy on bookable activities, and a time-slot picker (shared with Fever) |
| Priority | Low to medium |
| Confidence | **Partially verified.** Evidence: https://www.viator.com |

## 5. Foursquare (City Guide / Swarm)

| Item | Finding |
| --- | --- |
| Category | Place recommendations (City Guide app was sunset in 2024; *partially verified*). Check-ins live on in Swarm. Foursquare's business today is the Places API and open data (FSQ OS Places, released openly in 2024 under Apache 2.0). |
| Features to reproduce | Check-ins as an optional "I'm here" signal (privacy-first). Taste or tip snippets. |
| Data note | **FSQ OS Places** is a candidate free POI dataset for Part 6 (verify licence terms before use). |
| Priority | Medium (data source) / Low (UX) |
| Confidence | **Partially verified.** Evidence: https://docs.foursquare.com, https://opensource.foursquare.com/os-places/ |

## 6. OpenTable

| Item | Finding |
| --- | --- |
| Category | Restaurant reservations |
| Core functionality | Search by date, time and party size, which returns **available time-slot buttons**. Restaurant page (menus, reviews from verified diners, dining points). Waitlist. Experiences (ticketed dinners). |
| User journey | Choose party size, date and time → slots → pick a slot → confirm details → confirmation, reminders, modify or cancel → post-dining review (verified diner only) |
| Monetization | Restaurant subscription and per-cover fees |
| Unique features | Reviews limited to verified diners, and slot-first search |
| Features to reproduce | Party size, date and time search returning slot chips. "Verified attendee" review gating (only users who were checked in to an event or venue booking can review). |
| Priority | Medium (reservations are an integration, not core, at MVP) |
| Confidence | **Partially verified.** Evidence: https://www.opentable.com |

## 7. TheFork

| Item | Finding |
| --- | --- |
| Category | European restaurant booking (TripAdvisor group) |
| Core functionality | Like OpenTable, plus **discounts on specific time slots** (for example "-30%") and a Yums loyalty programme |
| Features to reproduce | Off-peak promotional badges on venue slots, and venue-run promotions |
| Priority | Low |
| Confidence | **Partially verified.** Evidence: https://www.thefork.com |

## Synthesis

1. **Place page template:** hero photos, name, category, rating and count, price level, open-now status, address and map, hours table, attributes, upcoming events at this venue (our RA tie-in), reviews, save, share, directions handoff.
2. **Search template:** map plus list split, category chips, filters (open now, price, distance, attributes, genre for clubs), pan-to-search, and a mobile bottom sheet.
3. **Trust:** verified-attendee reviews (OpenTable) and anti-spam (Yelp).
4. **Data:** OSM and Foursquare OS Places for base POIs. Google and Yelp only within API terms.

## Signed-in observation (2026-12-04)

### Google Maps "nightclubs berlin": **Verified (signed-in)**
- **Left panel (~408px):** a search combobox with Search and Close buttons. A filter chip row follows: **Rating** (menu), **Hours** (dialog) and **All filters**. Below that, the h1 "Results" with **Sort by** and Share.
- **The first result is "Sponsored"**, with a "Why this ad?" control.
- **Result row:** name (link), stars plus review count ("4.0 stars 7,664 reviews"), category ("Night club"), an open-state label ("Open" / "Closed"), the street, and a one-line editorial descriptor ("Multi-floor nightclub with outdoor area", "Cool techno dance club beside the river").
- **Map controls:** an "Update results when map moves" checkbox, plus Collapse side panel, Zoom and "From your device" (locate).
- **Place panel:** h1 name and category. Tabs: **Overview / Reviews / About**. Action row: **Directions, Save, Nearby, Send to phone, Share**. Info rows (address, website, plus code), each with its own **copy button**, and "Price range €20–50 per person, reported by 290 people". Then "Add missing information" (phone, hours), a Photos carousel with filters (All / By owner / Videos / Street View), and a **Review summary**: 4.0, "7,664 reviews", a "Reviews aren't verified" disclaimer and "Write a review". Reviews have search and sort.
- **Takeaway for us:** the panel can still be useful with **no hours data** (Sisyphos has none). We should show "Hours not listed" rather than hide the row, and treat crowd-sourced price ranges as a cheap, valuable signal.

### RA club page (as a venue page): **Verified (signed-in)**
See NIGHTLIFE: Follow, tabs (Overview / Upcoming / Past / News), followers, and stats ("events this year", "most listed artists").
