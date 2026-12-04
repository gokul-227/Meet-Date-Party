# UI/UX Reference Library A (signed-in observation, 2026-12-04)

Scope: Facebook, Tinder, OnlyFans, Patreon, observed signed-in and read-only via chrome-devtools a11y snapshots and landmark geometry (desktop 1728x857, mobile 390x844). These are **layout specs to re-implement with original Meet-Date-Party branding**: copy no assets, copy or trademarks. Other people's content is redacted. Raw snapshots are in the git-ignored `.local/research-evidence/signed-in/` folder.

Evidence levels: region widths, landmark names, control labels and mobile bar heights were **measured or read from the a11y tree**. Gesture physics (rotation, thresholds), exact keyboard mappings, tile pixel sizes and the out-of-profiles empty state are **inferred from common behaviour** and were not exercised, because swiping is a write action. Treat them as design suggestions.

Compared against: `src/components/social-shell.tsx`, `src/components/discovery/*.tsx`, `src/components/dating/dating-app.tsx`.

---

## 1. Social shell (reference: Facebook)

| Region | Spec |
| --- | --- |
| Top bar | Full width, 56px, sticky. Left: logo + search combobox (~240px). Centre: 5 icon tabs with active underline (Home, Reels/Video, Marketplace, Groups, Gaming). Right cluster ~184px: Menu (grid), Messages, Notifications, Account avatar: circular 40px buttons. |
| Badges | Unread count is a visual badge **and** part of the accessible name ("Notifications, 5 unread"). |
| Left nav | 360px, scrolls on its own. Profile row, primary destinations, "See more" expander, divider, "Your shortcuts" (joined groups), footer legal links. |
| Centre | Max ~680px column: Composer card → Stories rail → "Feed posts" heading → post cards. |
| Right rail | ~360px: birthdays/contacts. Floating "New message" FAB bottom-right. |
| Module layout | Groups / Marketplace / Events swap in their **own 360px left dashboard nav** (heading + settings cog, module search, sub-destinations, primary "Create new …" button, filters/categories) and a fluid main (1368px at 1728). |

**Composer**: avatar + pill button "What's on your mind?" opening a modal; a row of 3 quick actions (Live, Photo/video, Feeling).
**Stories rail**: first tile "Create story"; tiles ~112x200 with ring; "Next items" arrow button; region label "Stories".
**Post card**: header (avatar, author link, relative-time link, audience icon), overflow "Actions for this post", hide (X); body with "See more" truncation; media; reaction summary button ("Like: 4 people"); 3-button action bar React (hover/long-press opens reaction picker), Comment, Share; inline comment thread with Reply/React/"View N replies"; inline comment composer (emoji, photo, GIF, sticker).
**Groups list item**: name + "Last active N minutes ago" freshness line.
**Marketplace tile**: square image, price (bold), title, location; label "Title, price, place".
**Events dashboard**: search, Discover / Your events (collapsible) / Notifications, "Create new event", category list (~22 incl. Parties, Drinks, Dance, Music, Networking); main filter chips: My location, Any date, More.

## 2. Dating (reference: Tinder web)

| Region | Spec |
| --- | --- |
| Desktop | Left `aside` 375px fixed: header 87px (own avatar → profile, Boost, Explore, Work mode, Safety toolkit) + tabs **Matches / Messages**. Matches tab = grid, first tile "Likes you" (count, blurred upsell). Main: centred card stack **375x667**. |
| Card stack | Region labelled "Card stack"; top card has a photo carousel (tap left/right halves, segment indicators on top), name/age/distance overlay at the bottom with gradient, "open profile" (up arrow). Action row below: Rewind (small), Nope (large), Super like (small), Like (large), Boost (small). |
| Gestures | Drag with rotation (±15°) and "LIKE/NOPE" stamps fading in by offset; release threshold ~30% width; up swipe = super like. Keyboard: Left = nope, Right = like, Up = open profile, Down = close, Enter/Space = next photo. A dismissible "Keyboard shortcut" hint region. |
| Explore | Grid of large tiles in two groups: intents (Long-term, Short-term, New friends, Photo verified, Wants kids, Child-free) and interests (Travel, Sporty, Date night, Creatives, Foodies, Music lovers, Gamers …). Each opens a themed stack. |
| Profile/settings | One long sectioned list: tier upsell cards; boosts/incognito; account; premium filters (locked with label); discovery (location, distance slider with "only in range" switch, global switch); visibility radio (Standard/Incognito); enable discovery; block contacts; message controls; username; activity status; notifications; appearance (system/light/dark). |
| Error/empty | Modal "Unable to connect" with help link + "Remind me later"; out-of-profiles empty state with radar animation and "Expand distance" CTA. |
| Mobile 390px | Aside hidden; 48px top bar; full-bleed card; **48px fixed bottom tab bar** (Stack, Explore, Likes, Chat, Profile). |

## 3. Creator subscription (reference: OnlyFans fan view)

| Region | Spec |
| --- | --- |
| Desktop | Centred container ~1300px: sticky left nav 280px (Home, Discover, Notifications, Messages [count], Collections, Subscriptions, Add card, My profile, More, primary "New post" button) + main ~600px feed + right rail ~400px. |
| Home | Inline composer (textbox, media, poll, quiz, format), feed filter ("All"/lists), post card with handle + time, media, actions React · Comment · **Send tip** · bookmark, reaction count. Right rail: search posts; "Suggestions" carousel (creator cover cards, "Free" badge, "Show only free" toggle, refresh, "Discover more"); "Expired subscriptions". |
| Collections | Tabs User lists / Bookmarks; system lists (Fans, Following, Purchased, Restricted, Blocked) with "N users • N posts" or "empty"; create list; sort. Following: chips **All / Active / Expired / Attention required** with counts; card actions copy link, add to list, tip, subscription status button. |
| Messages | Two-pane: list (Newest first sort, chips All / Priority / Unread with counts, search, New message) + thread. Empty thread row "Chat is empty". |
| Unavailable route | Branded "Sorry, this page is not available" + back link. |
| Mobile | Left nav → **57px fixed bottom bar**; full-width main. |

## 4. Creator membership (reference: Patreon creator view)

| Region | Spec |
| --- | --- |
| Desktop | 72px icon rail (Home, Feed, Creator studio, Explore, Chats, Notifications, Create post, Your page, Your creators, Account) expanding to a studio sub-nav: Dashboard, Library, Page manager, Audience, Insights, Payouts, Moderation, Promotions. |
| Creator page | Cover + avatar + name heading, tabs **Home / Collections / Membership**, "Publish page" primary CTA while draft, owner-only "Customise page" controls, onboarding checklist cards with "Mark completed". |
| Membership empty | Heading "Build your paid membership", 3 value-prop blocks, single "Get started" CTA. (Tier cards/checkout not observable: no tiers.) |
| Explore | Search "creators or topics"; horizontally scrolling category chips with arrow buttons; "Popular this week" carousel of creator tiles (cover, name heading, overflow menu). |
| Mobile | Rail → 48px sticky top header; single column. |

---

## Gap list: what Meet-Date-Party's current UI lacks vs this

Based on reading `social-shell.tsx` (top nav, left "Community navigation" aside, main, right "Discover and connect" aside, mobile bottom nav), `discovery/*` (stories bar/viewer/composer, communities, go-together, chat, create menu, city selector) and `dating/dating-app.tsx` (Discover grid with Pass / Enhanced interest / Like buttons, match dialog, likes, connections, chat, settings, plans).

1. **No swipe card stack**: dating Discover has buttons, no pointer/touch drag, no rotation/stamps, no stack depth (0 pointer/drag handlers found).
2. **No rewind/undo** of the last pass.
3. **Partial keyboard support**: no documented Left/Right/Up shortcuts or hint region on the dating stack.
4. **No unread counts on shell icons**: Messages/Notifications buttons have static labels; no count badges or "N unread" in the accessible name.
5. **No Explore intent/interest tiles** for dating (themed stacks by goal: long-term, friends, tonight, verified).
6. **Dating desktop layout**: no persistent left Matches/Messages panel beside the stack; sections are separate routes.
7. **"Likes you" tile** at the head of matches is missing (exists as a page only).
8. **Settings are not one sectioned list** with visibility radio (Standard/Incognito), "only in range" switch and appearance setting.
9. **Module dashboards**: communities/events/go-together lack the 360px module-specific left nav (search, sub-destinations, primary "Create" button, category list) that Facebook uses for Groups/Events/Marketplace.
10. **Events filter chips** (Location, Date, More) and a category list are missing on events discovery.
11. **Group freshness** ("Last active N min ago") is not shown on community list items.
12. **Post card**: no reaction summary button ("N people") opening a who-reacted list, no "See more" truncation, no inline comment composer with media/emoji.
13. **Creator tipping on feed cards** ("Send tip" inline), plus subscription status chips (Active / Expired / Attention required) on a "Following" list are missing.
14. **Message list filters** (All / Unread / Priority with counts) are missing in `soc-chat.tsx`.
15. **Creator onboarding checklist** and a draft-then-"Publish page" state are missing; membership empty state lacks value-prop blocks.
16. **Branded unavailable/error states** with retry or "remind me later" (Tinder, OnlyFans) are inconsistent; loading skeletons exist only in some discovery modules.
17. **Lists/collections** (bookmarks, custom user lists) for saved people/creators/events are missing.
