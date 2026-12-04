# Professional Networking: Competitor Analysis (Category H)

Research date: 2026-12-04. Same method and confidence legend as NIGHTLIFE_COMPETITOR_ANALYSIS.md.

## 1. Luma (luma.com, formerly lu.ma)

| Item | Finding |
| --- | --- |
| Category | Event pages, registration and community calendars, dominant for tech, AI and startup gatherings |
| Core functionality | Hosts create events (free, paid, sliding-scale, **require approval**, token-gated) under a **calendar**, which acts as the community entity. People subscribe to calendars or city pages. Guest lists, email and SMS "blasts", check-in. |
| User journey | **Verified** on `luma.com/berlin`: header "Discover Events" / Sign In, a live local clock ("4:47 pm GMT+1"), "What's Happening in Berlin" with a short AI-style city blurb, a **Subscribe** button for city notifications, "Submit Event" (send an event to a city or calendar for curation), and an **Events** list grouped by day ("Today Friday"). Each row shows time, title, host ("By ..."), venue name, status badge (**Sold Out**, **Waitlist**) and an attendee avatar stack with "+N" counts. Footer: Discover, Pricing, Help, Get the App. The attendee flow (unverified directly, per help docs) is: event page → Register / Request to join → host approves → calendar invite and QR → check-in. |
| Navigation and IA | Discover (cities, categories such as AI, Crypto, Tech, Arts, Wellness, Climate), calendars, your events, profile. URL patterns: `/{city}`, `/{calendar-slug}`, `/{event-slug}`. |
| UI/UX | Minimal and airy, with a day-grouped timeline list, small rounded cover thumbnails, status pills, and avatar-stack social proof |
| Mobile experience | Responsive web plus app. Ticket QR in the app (*partially verified*). |
| Monetization | Free core. **Luma Plus** per calendar (about US$59 a month billed annually, or about $69 monthly per third parties) for more admins, newsletter sends, lower fees and similar. A platform fee on paid tickets. *Partially verified.* |
| Unique features | Calendar-as-community, approval-gated registration, city-level subscriptions, the "Submit Event" curation inbox, and avatar-stack social proof |
| Features to reproduce | Approval-required RSVP (host queue). Community calendars with subscribe. City subscribe with alerts. Status pills (Sold out, Waitlist, Approval required). Day-grouped timeline list. Attendee avatar stack (**only opted-in, visible attendees**, with "+N" for the rest). Submit-event-to-calendar curation. |
| Priority | **High** (tech gatherings, and a strong UI reference for the events list) |
| Confidence | **Verified** (city page) and **Partially verified** (pricing, approval). Evidence: https://luma.com/berlin, `.local/research-evidence/luma_berlin.png` (contains event cover art and attendee avatars, local only), https://help.luma.com/p/luma-plus, https://luma.com/pricing |

## 2. Lu.ma communities

Same product as Luma. "Communities" are **Luma calendars**: a branded page with an upcoming and past events feed, subscriber count, host list and a Subscribe CTA. A Plus subscription attaches to a calendar, not an account (help.luma.com). Reproduce this as a **Community page with an events feed and a Subscribe action**. Priority **High**. Confidence **Partially verified**.

## 3. LinkedIn

| Item | Finding |
| --- | --- |
| Category | Professional identity and network |
| Core functionality | Profiles (headline, experience, education, skills, featured), connections (two-way) and follow (one-way), feed, Groups, Events (online and in person, with attendee list), messaging, jobs, company pages |
| User journey | Profile setup → connect or follow → feed → events ("Attend", shows attendees to other attendees) → messaging |
| Monetization | Premium subscriptions, Recruiter and Sales Navigator, ads, jobs |
| Unique features | Professional graph with degrees of connection, endorsements, "open to" signals |
| Features to reproduce | **Optional** professional section on the profile (role, company, skills, "open to: cofounding, hiring, mentoring"). A connection degree badge on attendee lists. Professional event type. Do **not** reproduce jobs at this stage. |
| Priority | High (profile fields, networking intent) |
| Confidence | **Partially verified.** Directly observing logged-in LinkedIn surfaces would require login, which is not allowed. Evidence: https://www.linkedin.com (public pages), https://www.linkedin.com/help |

## 4. Startup Grind

| Item | Finding |
| --- | --- |
| Category | Global founder community: city chapters, monthly fireside chats, an annual conference |
| Core functionality | Chapter pages per city with an event list and RSVP, and chapter director roles (runs on the Bevy platform, *partially verified*) |
| Features to reproduce | Chapter model: a global brand with city chapters, each with local organisers (maps onto Community plus sub-communities) |
| Priority | Low to medium |
| Confidence | **Partially verified.** Evidence: https://www.startupgrind.com |

## 5. Product Hunt

| Item | Finding |
| --- | --- |
| Category | Daily product launch leaderboard and maker community |
| Core functionality | Daily ranked launches (upvotes), maker profiles, comments, collections, followers |
| Features to reproduce | Daily or weekly "trending" leaderboards (for example trending events or communities this week), maker or founder badges on profiles |
| Priority | Low |
| Confidence | **Partially verified.** Evidence: https://www.producthunt.com |

## 6. Devpost

| Item | Finding |
| --- | --- |
| Category | Hackathon hosting and project galleries |
| Core functionality | Hackathon listings (online or in person, prize pool, deadline, participants count, themes), registration, team formation, project submission galleries, judging |
| Features to reproduce | Hackathon event type with fields (themes, prize, submission deadline) and a "looking for teammates" flag, which matches "Find Someone to Go With" |
| Priority | Medium |
| Confidence | **Partially verified.** Evidence: https://devpost.com/hackathons |

## 7. Hackathon.com

| Item | Finding |
| --- | --- |
| Category | Hackathon aggregator listing global hackathons by city, country, date and topic |
| Features to reproduce | City and topic filters for hackathons, as an aggregation source for Part 6 (check terms) |
| Priority | Low |
| Confidence | **Unknown / partially verified.** Evidence: https://www.hackathon.com |

## Synthesis

- Professional networking = **profile section + event types (conference, meetup, hackathon, AI gathering) + communities (Luma calendars, Startup Grind chapters)**.
- Luma's city page is the strongest observed UI reference for a clean, day-grouped event list with status pills and social proof.
- "Looking for teammates" (Devpost) and "looking for someone to go with" share the same mechanism, so build it once.

## Signed-in observation (2026-12-04)

- **LinkedIn:** the owner's open LinkedIn tabs were job and company pages only. Feed, Events, Groups and My Network were **not observed** in this pass, to avoid navigating the owner's active job-search tabs. Confidence is unchanged.
- **Luma Discover (signed-in)** is the clearest professional-events reference for Berlin. The category tiles **Tech (3K) and AI (3K)** are the largest, and the featured events are founder, hackathon and newsletter meetups. This shows that "professional networking" in Berlin happens through event calendars. It suggests that our Networking module should surface Luma-style category tiles and calendars rather than a LinkedIn-style feed.
