# Events competitor analysis (Category D)

Research date: 2026-12-04. Logged-out public discovery pages were observed in an isolated Chrome context (no cookies from the owner's session). Organizer dashboards, checkout and check-in apps require accounts and are **unverified by direct observation**; their descriptions come from official help centres.

Evidence (git-ignored): `.local/research-evidence/eventbrite-discovery.jpeg`, `meetup-find.jpeg`, `luma-discover.jpeg`.

## Eventbrite

| Item | Detail |
| --- | --- |
| Product / Category | Eventbrite, ticketing and event discovery |
| Core functionality | Organizers create free or paid events (ticket types, capacity, promo codes, waitlist, custom questions, multi-date series), sell tickets, email attendees and check people in via the Organizer app (QR scan). Attendees discover, buy, then receive tickets in the app or email. |
| User journey (attendee) | **Verified (2026-12-04, /d/ca--san-francisco/events/):** the city page "Things to do in San Francisco", then curated rails ("After 8pm", "Editor's Picks", "Popular in San Francisco", "Online Events"), then cards with **Save** and **Share** buttons per event and a **Follow** organizer button, plus "Promoted" event labels. Then a "Things to do around San Francisco" nearby-cities block, "Points of Interest" and an SEO FAQ section ("Where are the best places for comedy shows...?"). Next steps (partially verified): event page, ticket selector, checkout (guest checkout allowed), confirmation email with QR, then the app ticket. |
| Navigation / IA | **Verified header:** logo, "Search events" input, Find Events, Create Events, Help Center (Find your tickets, Contact your event organizer), Find my tickets, Sign In. Breadcrumb Home > United States > Things to do in San Francisco. |
| UI/UX | Horizontal or grid rails of image cards (16:9 cover, title, date/time, venue, price "From $X", organizer, follower count); save heart and share icons on each card. Event page (partially verified): hero image, title, date/location summary, a sticky ticket box with price and "Get tickets", About, a refund policy section, a map, "More events from this organizer". Filters on search: date (Today, Tomorrow, This weekend), category, price (Free/Paid), format (online), language, currency. |
| Mobile | Native app with the same rails; tickets wallet; bottom tabs (Discover, Search, Likes, Tickets, Profile). Partially verified. |
| Monetization | Service fee per paid ticket (passed to buyer or absorbed); payment processing fee; organizer subscription plans (Flex/Pro) for marketing tools; promoted listings (**Verified: "Promoted" label on cards**). |
| Unique features | Massive SEO city pages; organizer follow; promoted events; waitlist; Organizer check-in app. |
| Features to reproduce | City discovery page with curated rails (Tonight / This weekend / Popular / Online); card Save and Share; follow organizer; date, category and price filters; event page with sticky ticket box; ticket types with capacity; waitlist when sold out; QR tickets and a check-in scanner; organizer dashboard (sales, attendees, export CSV, messages); refund policy field; city SEO FAQ blocks. |
| Priority | Critical |
| Research confidence | Verified (discovery IA and card actions); Partially verified (event page, checkout, organizer tooling via https://www.eventbrite.com/help/). Evidence: https://www.eventbrite.com/d/ca--san-francisco/events/ and eventbrite-discovery.jpeg |

## Meetup

| Item | Detail |
| --- | --- |
| Product / Category | Meetup, recurring interest groups and their events |
| Core functionality | Groups (organizer + co-organizers, members, approval questions); events with RSVP (Going / Not going), RSVP limit, waitlist, guests (+1), event chat/comments, attendee list, recurring events; Meetup+ / Pro for organizers. |
| User journey | **Verified (/find):** "Events near San Francisco, CA", a search box ("Search for anything" + location city/zip), an **Events / Groups** toggle, filter dropdowns **Any day, Any size, Any type (in-person/online), Within 18 miles (distance)**, a horizontal category scroller, Log in / Sign up. Next steps (partially verified): event page, RSVP (requires login and sometimes group join plus answering questions), then waitlist if full, then reminder emails, then attendance. |
| Navigation / IA | Logged-in: Home (your upcoming events, groups), Explore, Messages, Notifications, profile (partially verified). |
| UI/UX | Event card: date/time stamp, title, group name, attendee count with avatar stack, online/in-person badge. Group page: cover, name, location, member count, organizers, tabs About / Events / Members / Photos / Discussions, Join button. |
| Mobile | Native app; RSVP and chat central. |
| Monetization | Organizer subscriptions (paid groups; members pay nothing for most events); Meetup+ for members; optional event fees. |
| Unique features | Group-centric (events belong to groups); member approval questions; RSVP waitlist with automatic promotion. |
| Features to reproduce | Events/Groups toggle in discovery; distance, date and type filters; group join approval questions; RSVP with limit, guests and auto-promoting waitlist; attendee avatar stack; recurring events; group discussion board. |
| Priority | Critical |
| Research confidence | Verified (find page filters); Partially verified (RSVP/waitlist via https://help.meetup.com/). Evidence: https://www.meetup.com/find/ and meetup-find.jpeg |

## Luma

| Item | Detail |
| --- | --- |
| Product / Category | Luma (luma.com, formerly lu.ma), beautiful event pages and calendars (tech/community) |
| Core functionality | Event pages with registration (free or paid via Stripe), **approval-required registration**, waitlist, custom questions, tickets, QR check-in app, guest list visibility, calendars (communities) that people subscribe to, email blasts, Zoom integration. |
| User journey | **Verified (/discover):** "Discover Events", a "Featured Events <city>" list (location-inferred), "Browse by Category", "Featured Calendars" (with Follow buttons), "Explore Local Events" with a region switcher (Europe, Asia & Pacific, Africa, North America, South America). Next steps (partially verified): event page, Register (name/email, one-click if signed in), then pending approval or confirmed, then add to calendar, then QR at check-in. |
| Navigation / IA | Minimal header: Discover Events, Sign In. Logged-in: Events, Calendars, Discover, Create Event. |
| UI/UX | Clean, generous whitespace; square cover art; event page with a cover on the left and a details/registration card; host avatars; a "Going" avatar stack with count; a location map; an About section. |
| Mobile | Responsive web plus a native app (check-in scanner). |
| Monetization | Free tier with a fee on paid tickets; Luma Plus subscription removes the fee and adds features. |
| Unique features | Approval-based registration; calendars as subscribable communities; superb event page design. |
| Features to reproduce | Approval-required RSVP (host approves or declines); subscribable calendars for communities and venues; city "featured" pages with a region switcher; add-to-calendar (.ics); guest list visibility toggle; email blast to attendees. |
| Priority | High |
| Research confidence | Verified (discover IA); Partially verified (https://help.luma.com/). Evidence: https://luma.com/discover and luma-discover.jpeg |

## Fever

| Item | Detail |
| --- | --- |
| Product / Category | Fever, curated city experiences (Candlelight concerts, immersive shows) |
| Core functionality | City-scoped curated catalogue; time-slot ticketing; own-produced experiences; ratings. |
| Features to reproduce | Time-slot picker for experiences; city editorial lists; post-event ratings. |
| Priority | Medium |
| Research confidence | Partially verified (feverup.com public pages). |

## AllEvents

| Item | Detail |
| --- | --- |
| Product / Category | AllEvents, event aggregator |
| Core functionality | Aggregates events from many sources; city pages; categories; organizer tools. |
| Features to reproduce | This is the aggregation model for Meet-Date-Party's data engine: dedupe, source attribution, city/category pages. |
| Priority | High (data strategy) |
| Research confidence | Partially verified (allevents.in). |

## Partiful

| Item | Detail |
| --- | --- |
| Product / Category | Partiful, social invites for parties |
| Core functionality | Playful invite page (themes, effects); RSVP Going / Maybe / Can't Go; guest list with comments ("activity feed"); text/SMS-based invites; photo album after the event; co-hosts; no account needed for guests. |
| Features to reproduce | Shareable private invite link; Maybe RSVP; event activity wall; post-event photo album; low-friction guest RSVP. |
| Priority | High (Party / private events) |
| Research confidence | Partially verified (partiful.com, help). |

## Pollen

| Item | Detail |
| --- | --- |
| Product / Category | Pollen, festival and experience travel packages |
| Core functionality | Bundled tickets, travel and accommodation; payment plans. Company went into administration in 2022 (press); current status unverified. |
| Features to reproduce | Payment plans and group bookings (low priority). |
| Priority | Low |
| Research confidence | Unknown (status unverified). |

## Humanitix

| Item | Detail |
| --- | --- |
| Product / Category | Humanitix, non-profit ticketing |
| Core functionality | Booking fees go to charity; standard ticketing, check-in, accessibility info fields. |
| Features to reproduce | Accessibility info section on event pages. |
| Priority | Low |
| Research confidence | Partially verified (humanitix.com). |

## Eventzilla

| Item | Detail |
| --- | --- |
| Product / Category | Eventzilla, SMB event registration |
| Core functionality | Registration forms, ticketing, check-in, low fees. |
| Features to reproduce | Custom registration questions. |
| Priority | Low |
| Research confidence | Partially verified (eventzilla.net). |

## Cvent

| Item | Detail |
| --- | --- |
| Product / Category | Cvent, enterprise event management |
| Core functionality | Venue sourcing marketplace, attendee hub, badge printing, agendas, multi-session registration. |
| Features to reproduce | Agenda/sessions for multi-part events (later); venue-sourcing concept for the Venues module. |
| Priority | Low |
| Research confidence | Partially verified (cvent.com). |

## Event lifecycle to implement (synthesis)

1. **Discover:** city page, rails, then filters (date, category, price, distance, format, intent such as "go with someone").
2. **Event page:** hero image, a sticky RSVP/ticket box, host, attendee stack, map, policy.
3. **RSVP:** open, approval-required, or ticketed. When capacity is reached, a waitlist auto-promotes people.
4. **Confirmation:** .ics file and a QR code.
5. **Reminders:** notifications before the event.
6. **Check-in:** organizer scanner or manual list.
7. **After the event:** photos, ratings and follow-ups.
8. **Organizer dashboard:** sales and registrations, attendee CSV, messaging, check-in stats, payouts.

## Signed-in observation (2026-12-04)

Read-only observation in the owner's Chrome; evidence is in `.local/research-evidence/signed-in/`.

- **Eventbrite: Verified (signed-in) for the home and discovery IA.** The header holds a search box plus a separate **location combobox (prefilled "Berlin")** with a search button, then "Create event", **Updates, Likes and Tickets** (the signed-in utility nav). A hero ("Start with an idea, make it an event." plus "Create your event") puts organizer acquisition ahead of discovery. "Discover events in [City]" is a location combobox with tabs **All / For you / Today / This weekend**, which serve as the date presets. Each card shows: image, an urgency badge (**"ALMOST FULL", "GOING FAST"**), a "Promoted" label, an h3 title, a date line ("Mon, Mar 22 • 6:30 PM"), the venue, the price ("Free", "From €19.30") and a like button. The footer has SEO "Things to do in <nearby town>" links. The event page, My Orders and the create flow were not opened (to limit concurrent-tab navigation), so they stay Partially verified.
- **Luma: Verified (signed-in).** Top nav: **Events / Calendars / Discover**, a live local clock ("5:05 PM GMT+1"), "Create Event", Notifications and Account. **Home** has an h1 "Events" with an **Upcoming | Past** segmented toggle. Its empty state reads "No Upcoming Events" with the copy "You have no upcoming events. Why not host one?", which is a good model for our empty state. **Discover** shows "Featured Events Berlin" (View All, cards with date/time, title and venue), then "**Browse by Category**" as tiles with counts (Tech 3K, AI 3K, Arts & Culture 3K, Fitness 2K, Wellness 910, Food & Drink 557…), then "Featured Calendars" with a Follow button.
- **Meetup:** home was **Partially verified (signed-in)**. A Meetup+ "Flash Sale 50% off" modal with a countdown covered the page. The right rail had a "Going | Saved" region with the empty state "Looks like you're free" and a "Find events" CTA. The modal was not dismissed by any action beyond observation, so groups, RSVP and start-a-group were not observed.
- **Fever, Timeleft, LinkedIn:** not observed this session (LinkedIn tabs open were job and company pages only). The earlier confidence ratings stand.
