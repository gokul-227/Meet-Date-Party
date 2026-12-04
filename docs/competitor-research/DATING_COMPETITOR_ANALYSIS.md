# Dating competitor analysis (Category B)

Research date: 2026-12-04. Public pages and official help centres only. No account was created, no swiping or messaging was done, no profiles were viewed. Core swipe and match UIs are behind logins and are therefore **unverified by direct observation**: their descriptions come from official help/marketing pages and press.

Evidence: `.local/research-evidence/tinder-home.jpeg` (tinder.com logged-out, 2026-12-04).

## How serious, casual and companionship intents differ (synthesis)

| Intent | Reference product | Mechanics that signal intent |
| --- | --- | --- |
| Casual / high volume | Tinder | Fast card swipe, photo-first, minimal text; Super Like / Boost; "Relationship goals" chip on the profile; group modes ("Double Date", "Party of four"). |
| Balanced, safety-led | Bumble | Historically women message first (2026 reports: men may message first, 72h expiry for both); "dating intentions" badges; separate BFF (friends) app. |
| Serious / relationship | Hinge | "Designed to be deleted"; prompts + photos; like or comment on a *specific* prompt or photo; Most Compatible; "Your Turn" nudges; dating intentions and relationship type on the profile. |
| Open / kink / ethical non-monogamy | Feeld | Desires and interests tags, linked partner profiles, couples, Incognito mode. |
| Proximity / serendipity | Happn | "Crossed paths" timeline by location. |
| Companionship / friendship | Bumble BFF, Hinge (intentions), Badoo | Friend modes, groups, intent filters. |

**Implementation rule for Meet-Date-Party:** model intent as a first-class profile field (Serious relationship, Casual dating, Friendship/companionship, Activity partner, Open to see) that drives (a) filters, (b) a visible badge and (c) matching eligibility. Only show mutual-compatible intents by default.

---

## Tinder

| Item | Detail |
| --- | --- |
| Product / Category | Tinder (Match Group), casual and mainstream dating |
| Core functionality | Photo card stack; swipe right (like) / left (pass); a mutual like creates a match and unlocks chat. Super Like, Boost, Rewind, Passport, Explore hubs, Photo Verification, Double Date and group modes. |
| User journey | **Verified (landing):** hero "It starts with a swipe", Create account / Log in CTAs, cookie consent dialog. Marketing modules observed: "Party of four" (group/double dating), "Cosmic chemistry" (astrology context), "No skips", a safety section and an FAQ. Help-centre flow (partially verified): phone/social sign-up, then name, birthday, gender, interested in, photos (2+), interests and relationship goals, then location permission, then the card stack. |
| Navigation / IA | Logged-out top nav **Verified**: Product, Subscriptions, Safety, Support, Download, Gift Cards, Events, Log in. In-app (partially verified): bottom tabs (Discover/cards, Explore, Likes You (Gold), Chat, Profile). |
| UI/UX | Full-height card with a photo carousel (tap left/right), name, age, distance, intent chip; a five-button action row (Rewind, Nope, Super Like, Like, Boost); a "It's a Match" modal. |
| Mobile | Mobile-first; web app (tinder.com) mirrors it with keyboard arrows. |
| Monetization | Subscriptions **Verified as nav item** (Plus / Gold / Platinum per help centre); à la carte Super Likes and Boosts; gift cards (verified nav item). |
| Unique features | Swipe mechanic; Passport (change city); group dating (verified marketing module). |
| Features to reproduce | Card-stack discovery with like/pass/super-like, keyboard support and undo; mutual match then chat unlock; match modal; daily like limits; Boost as paid visibility (later phase); intent chip on cards. |
| Priority | Critical |
| Research confidence | Verified (signed-in, 2026-12-04: card stack, Explore, profile/settings, Matches/Messages tabs); Verified (landing IA and modules, https://tinder.com/, screenshot tinder-home.jpeg); Partially verified (in-app via https://www.help.tinder.com/). |

## Bumble

| Item | Detail |
| --- | --- |
| Product / Category | Bumble, dating, BFF (friends) |
| Core functionality | Swipe matching; historically women make the first move; Opening Moves (2024: preset questions the match answers). 2026 press reports say men may now message first, with a 72h window for both sides, dating-intention badges and an AI assistant ("Bee"). BFF was relaunched as a separate app (Sept 2025), focused on friend groups. |
| User journey | Sign up, photo verification, set mode and intentions, then swipe, match, first message within the expiry window, then extend or rematch (paid). |
| Navigation / IA | Bottom tabs: Profile, Discover/People, Liked You, Chats (partially verified). |
| UI/UX | Vertical scroll card (photos interleaved with prompts and badges) rather than a pure single photo. |
| Mobile | Mobile-first. |
| Monetization | Premium, Boost, SuperSwipe, Spotlight, Extend, Rematch. |
| Unique features | First-move rules; match expiry timer; separate BFF product. |
| Features to reproduce | Match expiry countdown (configurable, e.g. 72h); optional "opening question" per user; friendship mode separate from dating; verification badge. |
| Priority | Critical |
| Research confidence | Partially verified (press: https://fortune.com/2026/08/12/bumble-ends-women-make-the-first-move-men-messages-whitney-wolfe-herd-identity/ , https://techcrunch.com/2025/09/18/bumble-bffs-revamped-app-is-here-focusing-on-friend-groups-and-community-building ; https://ir.bumble.com). Sources conflict on whether Opening Moves is removed: unverified. |

## Hinge

| Item | Detail |
| --- | --- |
| Product / Category | Hinge (Match Group), relationship-oriented dating |
| Core functionality | Profile = 6 photos + 3 prompts (+ voice/video prompts, polls). The user "likes" or comments on a specific element. Standouts; Most Compatible daily pick; Roses; "We Met" post-date feedback; Your Turn limits; dating intentions and relationship type fields. |
| User journey | Detailed onboarding (vitals: height, religion, politics, kids, drinking and more, each with a "visible on profile" toggle), then prompts, then Discover (one profile at a time, vertically scrolled), then like or comment on an item, then they accept to match, then chat, then the "We Met" survey. |
| Navigation / IA | Bottom tabs: Discover, Standouts, Likes You, Matches, Profile (partially verified). |
| UI/UX | Long vertical profile; heart button on each photo and prompt opens a comment sheet; X button to skip. |
| Mobile | Mobile only. |
| Monetization | Hinge+ and HingeX subscriptions; Roses; Boosts. |
| Unique features | Element-level likes with comments; per-field visibility toggles; "We Met" feedback loop. |
| Features to reproduce | Prompt-based profiles (3 prompts from a library); like/comment on a specific prompt or photo; per-field visibility; daily "most compatible" pick; post-date feedback. Use these for the "Serious" intent mode. |
| Priority | High |
| Research confidence | Partially verified (https://help.hinge.co/). |

## Feeld

| Item | Detail |
| --- | --- |
| Product / Category | Feeld, open-minded / ENM / kink dating |
| Core functionality | Desires + interests tags; individuals and linked partner profiles; group chats; Incognito; Majestic subscription. |
| User journey | Sign up, choose sexuality/gender from an expanded list, desires, link a partner, then discover. |
| UI/UX | Dark, editorial style; tag chips. |
| Monetization | Majestic membership. |
| Features to reproduce | Linked-partner/couple profiles; expanded gender and orientation lists; incognito (visible only to people you liked); 18+ gating. |
| Priority | Medium |
| Research confidence | Partially verified (https://feeld.co/ help pages). |

## Badoo

| Item | Detail |
| --- | --- |
| Product / Category | Badoo (Bumble Inc.), mass-market dating, social |
| Core functionality | Encounters (swipe), People Nearby grid, verification, video chat; credits economy. |
| Monetization | Premium + credits (spotlight, gifts). |
| Features to reproduce | "People nearby" grid as an alternative to the card stack. |
| Priority | Low |
| Research confidence | Partially verified (badoo.com public pages). |

## OkCupid

| Item | Detail |
| --- | --- |
| Product / Category | OkCupid (Match Group), question-based matching |
| Core functionality | Hundreds of questions, each with your answer, acceptable answers and importance, which yield a match %; DoubleTake; intros. |
| Features to reproduce | Compatibility questions with importance weights and a match % shown on cards. |
| Priority | Medium |
| Research confidence | Partially verified (help.okcupid.com). |

## Happn

| Item | Detail |
| --- | --- |
| Product / Category | Happn, proximity dating |
| Core functionality | A timeline of people you crossed paths with (approximate location); Map; CrushTime game. |
| Features to reproduce | "Was at the same event/venue" signal, based on event RSVP and check-in rather than GPS tracking. This is a privacy-safer equivalent. |
| Priority | Medium |
| Research confidence | Partially verified (happn.com). |

## Grindr

| Item | Detail |
| --- | --- |
| Product / Category | Grindr, gay/bi/trans/queer men, location grid |
| Core functionality | Distance-sorted cascade grid; tribes/tags; Right Now (casual); albums; XTRA/Unlimited subscriptions. |
| Features to reproduce | Distance-sorted grid option; "Right now / available tonight" status (opt-in, expiring); fuzzy distance for privacy. |
| Priority | Medium |
| Research confidence | Partially verified (help.grindr.com). |

## HER

| Item | Detail |
| --- | --- |
| Product / Category | HER, LGBTQ+ women and queer people, dating plus community |
| Core functionality | Dating plus community feed and events. |
| Features to reproduce | Mixing dating with community posts and events (aligns with the Meet-Date-Party vision). |
| Priority | Low |
| Research confidence | Partially verified (weareher.com). |

## Pure

| Item | Detail |
| --- | --- |
| Product / Category | Pure, anonymous casual hookups |
| Core functionality | Ephemeral ads ("available now", expires in 1h); anonymous chat; subscription-only. |
| Features to reproduce | Expiring "plans tonight" posts that tie into Find Someone to Go With. |
| Priority | Low |
| Research confidence | Partially verified (pure.app). |

## Safety patterns seen across all dating apps (implement)
- Photo or selfie verification badge.
- Block and report available everywhere.
- Unmatch removes chat.
- Safety centre page (Tinder's "Safety" nav item verified).
- 18+ age gate at signup.
- Location shown as fuzzy distance only.
- Message filters ("Does this bother you?" / "Are you sure?" prompts on Tinder, per help centre).

## Signed-in observation (2026-12-04)

### Tinder web: Verified (signed-in)
Read-only; no swipes, boosts or purchases. Faces were not captured.
- **Desktop layout (1728px)**: fixed left `aside` 375px wide: top bar 87px ("Profile Photo You" link, BOOST button, Explore link, Work mode, Safety Toolkit), then tablist **Matches | Messages**, with a "Likes You" tile (blurred, upsell) at the head of the Matches grid. Main area (1353px) centres the **"Card stack" region at 375x667px**.
- **Card stack controls** (accessible names): REWIND, NOPE, SUPER LIKE, LIKE, plus a "FIRST IMPRESSIONS" (message-before-match) button; a "Keyboard Shortcut" region (dismissible "Hide Keyboard Shortcut") documents arrow-key controls.
- **Explore**: grid of intent and interest tiles as buttons: Long-term partner, Short-term fun, New friends, Photo Verified, Wants Kids, Child-Free, then interest hubs (Travel, Binge Watchers, Sporty, Date Night, Thrill Seekers, Creatives, Foodies, Nature Lovers, Music Lovers, Self Care, Gamers, Animal Parents). Each opens a themed card stack.
- **Profile / settings page** (single long scroll in the left panel): tier upsell cards (Platinum, Gold, Plus), Boosts remaining, Go Incognito; ACCOUNT SETTINGS (payment, restore purchases, email, phone, connected accounts, data, promo code); PREMIUM DISCOVERY (paid filters: has bio, interests, looking for, languages, zodiac, education, family plans, communication style, love style, pets, drinking, smoking, workout, social media); DISCOVERY SETTINGS (location, distance with "only show people in this range" switch, Global switch); CONTROL MY VISIBILITY (Standard / Incognito radio); ENABLE DISCOVERY switch; Block Contacts; MESSAGE PREFERENCES (Message Controls); WEB PROFILE username; MESSAGE DATA CONSENT; ACTIVITY STATUS; NOTIFICATIONS; APPEARANCE (system/light/dark).
- **Error state**: an "Unable to connect" dialog with FAQ link, app-store links and "Remind me again later" appeared on first load: a modal error plus a retry/defer pattern.
- **Mobile (390px)**: aside disappears; main fills the screen, 48px top bar (absolute) and a 48px **fixed bottom tab bar**.
