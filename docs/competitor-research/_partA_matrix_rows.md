# Part A rows for the architect to merge (categories A-D)

Confidence values: V = Verified, PV = Partially verified, U = Unknown.

## Feature replication matrix rows

| Meet-Date-Party feature | Reference product | Priority | Confidence |
| --- | --- | --- | --- |
| Three-column desktop shell (left nav, top bar, right rail) | Facebook | Critical | V |
| Social news feed with reactions, comments, share, save | Facebook | Critical | PV |
| Post overflow menu (save, hide, report) | Facebook | High | PV |
| Groups with privacy, join questions, admin queue | Facebook, Meetup | Critical | PV |
| Event Going/Interested + friends attending | Facebook Events | High | PV |
| Marketplace-style card grid (events, venues, creators) | Facebook Marketplace | High | PV |
| Stories (rings, 24h expiry, highlights) | Instagram | High | PV |
| Vertical short-video player | TikTok | High | PV |
| Text-post mode + threaded replies | Threads, X | Medium | PV |
| Trending / Who-to-follow right-rail modules | X | Medium | PV |
| Community rules sidebar, flairs, sort Hot/New/Top, mod queue | Reddit | High | PV |
| Opt-in nearby activity map (aggregate only) | Snapchat Snap Map | Medium | PV |
| Card-stack dating discovery (like/pass/super, undo) | Tinder | Critical | V (landing) / PV |
| Mutual match then chat unlock + match modal | Tinder, Bumble | Critical | PV |
| Group / double dating mode | Tinder ("Party of four") | Medium | V |
| Dating intent as a first-class field + badge + filter | Hinge, Bumble, Tinder | Critical | PV |
| Match expiry timer (e.g. 72h) | Bumble | Medium | PV |
| Prompt-based profiles, like/comment on a specific item | Hinge | High | PV |
| Per-field profile visibility toggles | Hinge | High | PV |
| Post-date feedback ("We Met") | Hinge | Low | PV |
| Friendship / companionship mode | Bumble BFF | High | PV |
| Compatibility questions with match % | OkCupid | Medium | PV |
| "Was at the same event" serendipity signal | Happn | Medium | PV |
| Distance-sorted grid + expiring "available tonight" status | Grindr, Pure | Medium | PV |
| Linked partner / couple profiles, incognito | Feeld | Medium | PV |
| Verification badge, block/report, safety centre | Tinder, Bumble | Critical | V (Safety nav) / PV |
| Creator subscriptions with price, bundles, trials | OnlyFans | Critical | PV |
| Multi-tier subscriptions, tier-gated posts | Fansly, Patreon | High | PV |
| PPV posts and PPV messages | OnlyFans | Critical | PV |
| Tips with presets and a message | OnlyFans, Ko-fi | High | V (tip button) / PV |
| Earnings ledger, hold period, payouts, KYC | OnlyFans, Patreon | Critical | PV |
| One-off digital products (shop) | Patreon, Ko-fi | Low | PV |
| AI-content disclosure label | Fanvue | Medium | PV |
| Founding-member tier + creator recommendations | Substack | Low | PV |
| City events discovery page with curated rails | Eventbrite | Critical | V |
| Card Save / Share / Follow organizer | Eventbrite | High | V |
| Promoted event placement | Eventbrite | Medium | V |
| Discovery filters: date, type, distance, Events/Groups toggle | Meetup | Critical | V |
| Ticket types, capacity, QR tickets, check-in scanner | Eventbrite | Critical | PV |
| RSVP limit, guests, auto-promoting waitlist | Meetup | Critical | PV |
| Approval-required RSVP | Luma | High | PV |
| Subscribable calendars (community/venue) | Luma | High | V (Featured Calendars + Follow) |
| Region switcher on discover | Luma | Low | V |
| Private invite link, Maybe RSVP, activity wall, photo album | Partiful | High | PV |
| Time-slot experiences | Fever | Medium | PV |
| Multi-source event aggregation + dedupe + attribution | AllEvents | High | PV |
| Organizer dashboard (sales, attendees CSV, messaging) | Eventbrite, Luma | Critical | PV |
| Accessibility info on event pages | Humanitix | Low | PV |

## User-journey notes
- **Social (Facebook):** sign up, friend suggestions, Home feed (composer, Stories, feed), react/comment/share, branch out via the left nav (Groups/Events/Marketplace), notifications bring the user back.
- **Dating casual (Tinder):** sign up, photos, intent, location, card stack, match modal, chat. Monetization interrupts at the like limit (Likes You is blurred until upgrade).
- **Dating serious (Hinge):** long onboarding with vitals and visibility toggles, 3 prompts, one-profile discover, like/comment on an element, recipient accepts, chat, "We Met".
- **Companionship (Bumble BFF):** separate mode, friend groups, community events.
- **Creator fan (OnlyFans/Patreon):** creator link, sign up with age check, pick tier/price, pay, gated feed, PPV unlock and tips, DM.
- **Creator (Patreon):** page, define tiers, publish, gated posts, insights, payouts (fee shown).
- **Events attendee (Eventbrite):** city page rails, filters, event page, tickets (guest checkout), QR, reminder, check-in.
- **Events community (Meetup):** find (Events/Groups toggle), join group (answer questions), RSVP, waitlist, attend, discussion.
- **Events invite (Luma/Partiful):** link, register (approval may be required), add to calendar, check-in, photos.

## UI/UX reference notes
- **Shell:** white top bar; grey canvas; centre feed max ~680px; left nav with icon + label rows and the selected item tinted; right rail modules as cards with a title and "See all".
- **Cards:** event card uses a 16:9 cover, date stamp, title, venue, price, attendee avatar stack and Save/Share icons (Eventbrite verified). Creator card uses cover, avatar, name, price CTA. Dating card is full-height with a photo carousel and an intent chip.
- **Locked content:** blurred preview, padlock, "Unlock for $X". Never send the media URL.
- **Filters:** chip/dropdown row under the search bar (Meetup: Any day / Any type / Within N miles).
- **Dialogs:** a match modal and a ticket/RSVP sheet (bottom sheet on mobile).
- **Mobile:** bottom tab bar with 5 items and a central Create button; the left nav collapses into a Menu tab (Facebook pattern).
- **Do not copy** brand assets, logos, exact colours/icons or code from any competitor.
