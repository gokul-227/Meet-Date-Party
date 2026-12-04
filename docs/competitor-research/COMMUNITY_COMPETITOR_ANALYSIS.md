# Communities and Meeting People: Competitor Analysis (Category F)

Research date: 2026-12-04. Same method and confidence legend as NIGHTLIFE_COMPETITOR_ANALYSIS.md. Screenshots are in `.local/research-evidence/` (git-ignored). Note that screenshots may contain avatar thumbnails of real users. They are kept local only and must never be committed or published.

---

## 1. Meetup

| Item | Finding |
| --- | --- |
| Category | Interest-group communities and recurring local events |
| Core functionality | Groups (organiser-run, member lists, discussions) host events. Members RSVP and join waitlists. Discovery by location, date, size and category. |
| User journey | Land on `/find/` → location defaulted (Berlin in test) → filter (Any day, Any size, Any type, distance "Within 30 kilometers") → category chips → event card → event page (RSVP "Attend", waitlist when full) → join the group → receive future-event notifications → group chat and discussions |
| Navigation and IA | **Verified:** header with Log in / Sign up and language selector. Tabs **Events \| Groups**. Filter row: date, group size, event type (in person or online), radius. Category chips: New Groups, Social Activities, Hobbies & Passions, Sports & Fitness, Travel & Outdoor, Career & Business, Technology, Community & Environment, Identity & Language, Games, Dancing, Support & Coaching, Music, Health & Wellbeing, Art & Culture, Science & Education, Pets & Animals, Religion & Spirituality, Writing, Parents & Family, Movements & Politics. |
| UI/UX | Search-results layout: filter bar on top, then a card list. **Verified observation:** while the page was scrolled anonymously, a Google sign-in (one-tap or OAuth) redirect fired. Meetup pushes sign-in hard. The flow was abandoned immediately, and no login was attempted. |
| Mobile experience | Native apps. Event reminders, group chat and Meetup+ DMs (*partially verified*). |
| Monetization | Organiser subscriptions (Starter free, Standard, Pro) and a member subscription, **Meetup+** (unlimited DMs, priority waitlist, full member lists). Ticketed events with fees. Source: meetup.com/blog/new-to-meetup-plus-october-2024. *Partially verified.* |
| Unique features | The group is the durable unit and events are its instances. A waitlist is auto-enabled when an attendee limit is set (but not for paid events). Priority waitlist is a paid perk. |
| Features to reproduce | Community entity with roles (owner, organiser, member). Recurring events. RSVP plus a capacity-limited waitlist with automatic promotion. Category taxonomy (use the verified list above as a starting point). Location, radius, date and type filters. |
| Priority | **Critical** |
| Confidence | **Verified** (find page and filters) and **Partially verified** (monetization, waitlist). Evidence: https://www.meetup.com/find/?location=de--Berlin&source=EVENTS, `.local/research-evidence/meetup_find_berlin.png`, https://www.meetup.com/blog/new-to-meetup-plus-october-2024 |

## 2. Timeleft (the key reference for "Go Out Together")

| Item | Finding |
| --- | --- |
| Category | Algorithmic stranger matching for small-group social meals and drinks |
| Core functionality | Weekly gatherings in which Timeleft puts you in a group of strangers (dinner groups of about 6, "five new faces"; app-store copy says groups of 4 to 6) at a venue it books. |
| User journey (**verified homepage copy**) | 1) **Choose your activity:** dinners, drinks, coffee or walks (footer also lists women-only dinners). 2) **Book your spot:** pick city, language and availability. Timeleft handles venue, group and logistics. 3) **Show up:** "We reveal the location and your group just before." A 3-step **personality quiz** is embedded on the landing page (step 1 asks: "Your opinions are usually guided by: Logic and facts / Emotions and feelings"). Homepage tagline: "No bios. No swiping. No planning." |
| Matching (how strangers are matched) | Inputs are the personality questionnaire, interests and age. Groups are balanced on "chemistry", age balance, energy and mindset. **Not** matched on profession, nationality or relationship status, so that people who wouldn't normally meet end up together. The algorithm is not public, and a Pratt design critique flags the lack of transparency. Sources: Timeleft help centre "How does Timeleft match me with a group" (WebFetch returned 403. Content taken from search snippets, so *partially verified*), App Store listing. |
| Reveal mechanics | Restaurant revealed shortly before the gathering. In some cities, a "Last Drink" bar location unlocks in the app about one hour after dinner starts, letting the group (or a merged larger group) continue. *Partially verified.* |
| Navigation and IA | **Verified** header: Events, About, Essays, Careers, Locations, Log in, Sign up, city chip (Berlin). Footer: Events (Dinners, Women-only dinners, Drinks, Coffee, Walks), Who it's for (Singles, Expats, Introverts), Safety Guidelines, Community Guidelines, Help Center. |
| UI/UX | Single-column marketing landing, a three-step "How it works", activity cards each with a Book CTA, social proof (4M+ members, 300,000+ dinners, 4,000+ bookings a day, 52 countries and 200+ cities, as claimed on the page), review quotes, and an FAQ accordion ("How are groups assigned?", "Is Timeleft for making friends or for dating?"). |
| Mobile experience | App-first. Booking, reveal and post-event feedback happen in the app (*partially verified*). |
| Monetization | Paid subscription or ticket per gathering. Meal paid separately at the venue (*partially verified*). |
| Unique features | Zero-effort planning, a surprise group, a timed reveal, and a fixed weekly ritual (same weekday in every city). Explicitly positioned for friends, with a "Singles" audience page. |
| Features to reproduce | **Group outing matchmaking:** compatibility questionnaire, availability and language preferences, group size of 4 to 6, a balancing constraint (age band, gender mix), venue chosen by the platform or organiser, timed location reveal, post-event "would meet again" feedback feeding mutual reconnection (only when both sides say yes), safety guidelines and reporting. |
| Priority | **Critical** (direct input to PART 10) |
| Confidence | **Verified** (landing page flow, quiz, activities, IA) and **Partially verified** (algorithm inputs, reveal timing). Evidence: https://timeleft.com/, `.local/research-evidence/timeleft_home.png`, https://apps.apple.com/app/id6466442949, https://ixd.prattsi.org/2025/02/design-critique-timeleft-app/, https://www.vice.com/en/article/v7bnpb/timeleft-friend-finding-platform-review |

## 3. Couchsurfing (Hangouts and travel companions)

| Item | Finding |
| --- | --- |
| Category | Hospitality exchange and traveller-local meetups |
| Core functionality | Stays (hosting) backed by a references system, plus **Hangouts**: an "I'm free right now" status that shows you to nearby members who want to do something too |
| User journey (Hangouts) | Open the mobile app → create a Hangout (activity plus optional note, flexible on location or not) → it appears on a map or list of nearby members → others tap **Ask to Join** → the creator admits people, so the group grows as more are admitted → chat to coordinate → meet. Most common use: "sharing a meal". Mobile only. Group Hangouts have been returned (support article "Are Group Hangouts Back"). |
| Trust | References after interactions and verification. Couchsurfing introduced a paid membership or verification in 2020 (*partially verified*). Forum reports describe Hangouts misused as a dating app and unwanted attention, which is a safety lesson. |
| Monetization | Membership or verification fee (*partially verified*) |
| Unique features | Ephemeral, location-based availability. Ask-to-join with host admission. Long-form references as reputation. |
| Features to reproduce | "I'm going / free tonight" ephemeral status tied to an event or area, ask-to-join with the creator's approval, post-meet references, expiry. **Safety mitigations:** report and block, women-only or same-gender filters, intent labels (friends vs dating), rate limits. |
| Priority | **High** |
| Confidence | **Partially verified** (help-centre content via search snippets. Direct fetch returned 403). Evidence: https://support.couchsurfing.org/hc/en-us/articles/50037397548827-How-Do-Hangouts-Work, https://support.couchsurfing.org/hc/en-us/articles/54027327829915-Are-Group-Hangouts-Back, https://explore.com/1353457/meet-new-people-while-traveling-couchsurfing-hangout-feature |

## 4. Geneva

| Item | Finding |
| --- | --- |
| Category | Group chat and community app ("home for your groups"): rooms for chat, posts, audio and video, events |
| Core functionality | Community "homes" with multiple rooms and an event-scheduling room, plus a discovery directory of public groups |
| Features to reproduce | Community spaces with channels and an events tab |
| Priority | Medium |
| Confidence | **Unknown / partially verified.** The product's current status should be re-checked (ownership changes reported). Evidence: https://www.geneva.com (not fetched) |

## 5. Bumble For Friends (formerly Bumble BFF)

| Item | Finding |
| --- | --- |
| Category | Platonic one-to-one and group friend matching |
| Core functionality | Swipe or browse friend profiles, mutual match, chat, and interest-based groups (*partially verified*) |
| Monetization | Freemium with premium subscription |
| Features to reproduce | Explicit "friends" intent mode distinct from "dating", reusing the dating swipe infrastructure |
| Priority | High (intent separation) |
| Confidence | **Partially verified** (product knowledge). Evidence: https://bumble.com/bff |

## 6. InterNations

| Item | Finding |
| --- | --- |
| Category | Expat community with city "communities", official events and member-run activity groups |
| Core functionality | City communities with ambassador-hosted official events and member-hosted activities, plus a forum and city guides |
| Monetization | Albatross premium membership (access to more events and messaging) |
| Features to reproduce | Ambassador or host role for verified community leads, and "new in town" onboarding |
| Priority | Medium |
| Confidence | **Partially verified** (product knowledge). Evidence: https://www.internations.org |

## 7. Facebook Groups

| Item | Finding |
| --- | --- |
| Category | Community groups inside a social network |
| Core functionality | Public, private and hidden groups, membership questions, admin approval, rules, feed, events, chats, announcements, moderation tools |
| Features to reproduce | Privacy tiers (public, private, hidden), join questions, admin approval queue, pinned rules, group feed, group events. Shell UX is covered by the category A agent. |
| Priority | **Critical** (shape of the communities feature) |
| Confidence | **Partially verified** (product knowledge, plus docs/FACEBOOK_UI_RESEARCH.md in this repo) |

## 8. Discord

| Item | Finding |
| --- | --- |
| Category | Real-time community servers |
| Core functionality | Servers containing channels (text, voice, stage, forum), roles and permissions, scheduled events, server discovery |
| Features to reproduce | Role-based permissions per community, channels inside larger communities, scheduled-event objects tied to a community |
| Priority | Medium |
| Confidence | **Partially verified** (product knowledge) |

## 9. Heylo

| Item | Finding |
| --- | --- |
| Category | Lightweight community app for run clubs, social clubs and similar groups (events, chat, payments for memberships and dues) |
| Core functionality | Group page, events with RSVP, group chat, membership payments |
| Features to reproduce | Collecting paid membership for a community (ties to the creator monetization category) |
| Priority | Low to medium |
| Confidence | **Unknown.** Evidence: https://www.heylo.com (not fetched) |

---

## Synthesis

- **Communities** = Meetup group model + Facebook Groups privacy and moderation + Discord roles and channels (later).
- **Meeting strangers.** Two complementary models:
  - **Algorithmic group assignment** (Timeleft): the platform forms groups and the user just shows up.
  - **Ask-to-join open plans** (Couchsurfing Hangouts): a user posts a plan and others request to join.
  - "Go Out Together" should support **both**, anchored to a specific event or venue.
- **Safety learnings.** Couchsurfing Hangouts drifted into unwanted dating. Mitigate with explicit intent labels (friends, dating or either), filters, report and block, and approval by the plan owner.

## Signed-in observation (2026-12-04)

- **Meetup: Partially verified (signed-in).** The home page was blocked by a Meetup+ upsell modal ("Flash Sale 50% off", a 60-minute countdown and a "Let's go!" button). Our takeaway is the reverse: do not gate the first screen with a paywall modal. The persistent right rail had a "Going / Saved" module with the empty state "Looks like you're free" and a Find events CTA. Group, event and RSVP pages were not opened.
- **Luma Calendars: Verified (signed-in) at nav level.** Calendars is a first-class top-nav item alongside Events and Discover. Discover ends with "Featured Calendars" carrying Follow buttons. This calendar-as-community model maps directly to our Communities, with a follow-to-subscribe behaviour.
- **RA follow model:** clubs and promoters each have a Follow button and a public follower count. "MORE ON <promoter>" blocks on event pages act as the community surface.
