# Social competitor analysis (Category A)

Research date: 2026-12-04. Method: public, logged-out pages only, read-only; plus prior signed-in **passive** Facebook shell inspection from 2026-11-27 (docs/FACEBOOK_UI_RESEARCH.md, no personal content retained) and public help centres. No login, posting, messaging or settings changes. Names and faces are not recorded.

Confidence legend: **Verified** = observed this program on a live public page or prior passive inspection; **Partially verified** = official help/marketing docs or press, not directly observed; **Unknown/unverified** = not observable without login; implement independently.

Screenshot evidence lives in `.local/research-evidence/` (git-ignored). This session's Chrome budget went to the Events and Dating reference products (see EVENTS/DATING docs). Social products sit behind logins, so their logged-out pages show little more than sign-in walls.

---

## Facebook (PRIMARY UI REFERENCE)

| Item | Detail |
| --- | --- |
| Product | Facebook (Meta) |
| Category | Social network, groups, events, marketplace, video |
| Core functionality | Friend graph plus follow graph; ranked News Feed of posts (text, photo, video, link, check-in, life event); Stories; Reels; Groups (public/private, admins, rules, membership questions); Events (create, Going/Interested, invite, discussion); Marketplace (local listings); Messenger; Pages for businesses; Notifications; Search. |
| User journey | 1) Sign up with name, DOB, gender, email/phone. 2) Friend suggestions (contacts, PYMK). 3) Land on Home feed. 4) Interact: react (6 reactions), comment, share, save. 5) Branch into Groups, Events, Marketplace, Watch/Reels from the left nav or top tabs. 6) Notifications pull the user back in. |
| Navigation / IA | **Verified (2026-11-27 passive):** a top banner with centre tabs Home / Reels (Video) / Marketplace / Groups (also Gaming on some accounts). Right-side controls: Menu grid, Messenger, Notifications, account avatar. Left rail "Shortcuts" region: own profile, Friends, Saved, Memories, Groups, Feeds, then "See more" and the user's group shortcuts. Main column: composer ("What's on your mind?"), Stories strip, then feed. Right "complementary" rail: sponsored, birthdays, contacts/online list, group conversations. |
| UI/UX layout and interactions | Three-column desktop layout (left ~360px, centre ~680px feed, right ~360px). White top bar, light grey canvas, white rounded cards with soft shadow, blue accent for the selected tab (underline). Post card: avatar + name + timestamp + privacy icon + overflow menu; body; media; reaction summary + comment/share counts; action row (Like / Comment / Share); inline comment composer. Long-press or hover on Like opens the reactions picker. Each card has its own overflow menu (Save, Hide, Snooze, Report). Groups: cover image, name, privacy + member count, tabs (Discussion, Featured, People, Events, Media, Files), Join button, an About panel on the right. Events: cover, date block, title, host, Going/Interested/Invite buttons, details, a location map card, a Discussion tab. Marketplace: a left filter rail (category, location radius, price) and a responsive grid of square image cards with price, title and location. |
| Mobile experience | Partially verified: the native app has a bottom or top tab bar (Home, Video, Friends, Marketplace, Notifications, Menu) and the composer at the top of the feed. The left nav collapses into the "Menu" tab. |
| Monetization | Ads (feed, Stories, Reels, Marketplace, right rail); Meta Verified subscription; boosted posts; Marketplace shipping fees (limited regions); creator monetization (Stars, subscriptions, in-stream ads). |
| Unique features | Real-identity graph; Groups at massive scale with admin tooling; Events tied to the friend graph ("friends going"); Marketplace; Memories. |
| Features to reproduce (independent) | Three-column shell (left destinations, centre feed, right contextual rail); top bar with search, Create and notifications; feed cards with reactions, comments, share and save; Stories strip; Groups with privacy, join requests, rules, admin queue; Events with Going/Interested and "friends attending"; Marketplace-style card grid for events, venues and creators; Saved collections; overflow menu with hide/report. Do not copy Meta branding, icons or code. |
| Priority | Critical |
| Research confidence | Verified (signed-in, 2026-12-04: Home, Groups, Marketplace, Events); Verified (shell IA, 2026-11-27 passive inspection); Partially verified (Groups/Events/Marketplace detail from help centre facebook.com/help); Unverified: exact pixel metrics and feed ranking. Evidence: docs/FACEBOOK_UI_RESEARCH.md; https://www.facebook.com/help/ |

## Instagram

| Item | Detail |
| --- | --- |
| Product | Instagram (Meta) |
| Category | Photo/video social, creators |
| Core functionality | Follow graph; Home feed of photo/carousel/Reels posts; Stories (24h) with stickers (poll, question, link); Reels (vertical short video); Explore grid; DMs; Close Friends; Notes; Broadcast channels; Subscriptions for creators. |
| User journey | Sign up, then suggested follows, then Home feed + Stories tray, then tap a story ring, double-tap like / comment / send via DM / save, then post via the "+" button. |
| Navigation / IA | Web: left vertical nav (Home, Search, Explore, Reels, Messages, Notifications, Create, Profile, More). Mobile: bottom tab bar (Home, Search/Explore, Create, Reels, Profile); DMs top-right. |
| UI/UX | Single centred feed column; story ring avatars; edge-to-edge media; heart/comment/share/save icon row; profile = avatar + counts + bio + highlights + 3-column grid with tabs (posts, reels, tagged). |
| Mobile experience | Mobile-first; vertical swipe through Reels; tap left/right in Stories. |
| Monetization | Ads in feed, Stories, Reels and Explore; creator subscriptions, gifts, badges; shopping. |
| Unique features | Story highlights, Close Friends lists, Explore grid. |
| Features to reproduce | Stories with ring indicators and 24h expiry; highlights on profiles; profile grid; double-tap like; Close Friends audience for stories. |
| Priority | High |
| Research confidence | Partially verified (help.instagram.com and general public docs; feed requires login). |

## Threads

| Item | Detail |
| --- | --- |
| Product / Category | Threads (Meta), text-first microblogging |
| Core functionality | Short text posts with media, replies, reposts, quotes; For You / Following feeds; topics (tags); fediverse sharing. |
| User journey | Sign in via an Instagram account, import follows, scroll the For You feed, reply or repost. |
| Navigation / IA | Web: slim left icon rail (Home, Search, Create, Activity, Profile); centre column with a feed switcher. |
| UI/UX | Minimal monochrome; threaded replies drawn with a vertical connector line. |
| Mobile | Bottom tab bar, the same five destinations. |
| Monetization | Ads (rolled out 2025, per press). |
| Unique features | Instagram identity reuse; topic tags; fediverse. |
| Features to reproduce | Lightweight text-post mode in the feed; reply threads with a connector line; feed switcher (For you / Following). |
| Priority | Medium |
| Research confidence | Partially verified (public docs, help.instagram.com/threads). |

## X

| Item | Detail |
| --- | --- |
| Product / Category | X (formerly Twitter), real-time microblog |
| Core functionality | Posts, replies, reposts, quotes, likes, bookmarks; For You / Following tabs; Lists; Communities; Spaces (audio); DMs; Community Notes; Grok AI. |
| User journey | Sign up, pick interests, suggested follows, timeline, engage. |
| Navigation / IA | Left nav (Home, Explore, Notifications, Messages, Grok, Lists, Bookmarks, Communities, Premium, Profile, More, Post button); right rail (search, "What's happening" trends, "Who to follow"). |
| UI/UX | Three-column layout similar to Facebook but denser; inline composer at the top of the timeline. |
| Mobile | Bottom tabs; floating compose button. |
| Monetization | Ads; Premium subscription tiers; creator subscriptions and revenue sharing. |
| Unique features | Trends, Community Notes, Spaces. |
| Features to reproduce | Trending topics module in the right rail; "Who to follow" module; bookmarks; floating Create button on mobile. |
| Priority | Medium |
| Research confidence | Partially verified (help.x.com). |

## Reddit

| Item | Detail |
| --- | --- |
| Product / Category | Reddit, interest communities and forums |
| Core functionality | Subreddits with moderators and rules; posts (text, link, image, video, poll); up/down votes; nested comments; flairs; awards; chat; Answers (AI). |
| User journey | Browse logged-out (public), join communities, vote and comment, post with a flair, then (optionally) moderate. |
| Navigation / IA | Top bar search; left nav (Home, Popular, Explore/All, Communities list, Resources); centre feed with sort (Best/Hot/New/Top); right rail shows community info, rules and moderators on community pages. |
| UI/UX | Card or compact view toggle; vote column; collapsible comment threads. |
| Mobile | Bottom tabs (Home, Communities, Create, Chat, Inbox). |
| Monetization | Ads; Reddit Premium; data licensing. |
| Unique features | Pseudonymous identity; voting-based ranking; strong moderator tooling; community rules sidebar. |
| Features to reproduce | Community rules sidebar; post flairs and tags; sort options (Hot/New/Top); collapsible threaded comments; moderator queue and removal reasons. |
| Priority | High (for Communities) |
| Research confidence | Partially verified (public logged-out browsing is possible; support.reddithelp.com). Not re-observed this session. |

## Snapchat

| Item | Detail |
| --- | --- |
| Product / Category | Snapchat, camera-first messaging |
| Core functionality | Ephemeral Snaps, Chat, Stories, Spotlight (short video), Snap Map (friends' locations and local heat), Lenses, Streaks. |
| User journey | Opens to the camera, capture, send to friends or post to a story; swipe left for Chat, right for Stories/Spotlight. |
| Navigation / IA | Bottom bar: Map, Chat, Camera, Stories, Spotlight. |
| UI/UX | Full-screen camera; gesture-driven navigation. |
| Mobile | Mobile only (a limited web version exists). |
| Monetization | Ads; Snapchat+ subscription. |
| Unique features | Snap Map, ephemerality, streaks. |
| Features to reproduce | Opt-in map of "what's happening nearby" (events and venue heat, never real-time personal location by default); ephemeral stories. |
| Priority | Medium |
| Research confidence | Partially verified (help.snapchat.com). |

## TikTok

| Item | Detail |
| --- | --- |
| Product / Category | TikTok, short-form vertical video |
| Core functionality | For You algorithmic feed, Following, LIVE with gifts, duet/stitch, sounds, comments, DMs, TikTok Shop, Nearby/local feed (some regions). |
| User journey | Opens directly into autoplaying full-screen video (works logged-out on web); swipe up for the next one; like/comment/share/save on a right-side action column; follow the creator from the avatar "+" button. |
| Navigation / IA | Mobile bottom bar: Home, Friends/Discover, Create (+), Inbox, Profile. Top tabs: Following / For You (+ LIVE, Explore). Web: left nav (For You, Explore, Following, LIVE, Upload, Profile). |
| UI/UX | Full-bleed video; right action column; caption and sound bottom-left; comment bottom sheet. |
| Mobile | Mobile-first; vertical snap scroll; autoplay with sound. |
| Monetization | Ads; LIVE gifts (coins); Shop commissions; creator rewards programme. |
| Unique features | Interest-graph ranking independent of follows; sounds as remixable assets. |
| Features to reproduce | Vertical snap-scroll video experience (Videos destination); right action column; comment bottom sheet; autoplay muted by default on web. |
| Priority | High |
| Research confidence | Partially verified (support.tiktok.com; public web feed). Not re-observed this session. |

---

## Cross-product takeaways for Meet-Date-Party
1. Adopt Facebook's three-column desktop shell exactly as specified in PART 5.1, with original branding.
2. Use the Instagram Stories model (rings, 24h expiry, highlights).
3. Use the TikTok vertical player for /videos.
4. Use Reddit-style community rules and moderation for Communities.
5. Use X- and Facebook-style right-rail modules ("Trending", "People you may know").
6. Location features (Snap Map-like) must be opt-in and aggregate only.

## Signed-in observation (2026-12-04)

Method: owner's signed-in Chrome, chrome-devtools a11y snapshots plus landmark geometry (viewport 1728x857), strictly read-only (navigation links only). Snapshots kept in git-ignored `.local/research-evidence/signed-in/`. Other people's names and content redacted.

### Facebook: Verified (signed-in)
- **Global top bar (56px, full width)**: logo + "Search Facebook" combobox (left); centre tab nav (Home, Reels, Marketplace, Groups, Gaming); right "Account Controls and Settings" cluster (~184px): Menu grid, Messenger, Notifications with unread count in the accessible label ("Notifications, 5 unread"), Account/profile.
- **Home**: left "Shortcuts" nav (profile, Meta AI, Friends, Saved, Memories, Feeds, "See more", then "Your shortcuts" listing joined groups, then footer links). Centre: "Create a post" region (avatar + "What's on your mind?" button, then Live video / Photo-video / Feeling-activity), then "Stories" region (Create story tile first, horizontal rail, "Next items" button), then "Feed posts" heading. Post card: author link, relative timestamp link, "Actions for this post" overflow, "Hide post" control, media, then React (long-press menu) / Comment / Share and a reaction summary button ("Haha: 34 people"). Right rail: Birthdays, contacts; floating "New message" button bottom-right.
- **Groups** (`/groups/feed`): left 360px nav: "Groups" heading + settings cog, "Search groups", Your feed / Discover / Your groups, "Create new group" button, "Groups you've joined" list where each item carries "Last active N minutes ago". Main: "Recent activity" feed of group posts with inline comment threads (reply, react, "View 1 reply") and an inline comment composer (emoji, photo, GIF, sticker, avatar sticker).
- **Marketplace**: left nav: heading + settings, "Search Marketplace", Browse all / Notifications / Marketplace status / Buying / Selling, "Create new listing", location+radius button ("Within 30 km"), category list, "Buy and sell groups". Main: "Today's picks" grid of listing tiles; accessible label pattern "Title, price, place, listing id".
- **Events**: 360px left "Event Dashboard" nav (Search events, Discover events, Your events (collapsible), Notifications, Create new event, Categories list of ~22 incl. Parties, Drinks, Dance, Music, Professional Networking). Main (1368px): "Discover events" with filter chips My location / Any date / More.
- Dating entry: not visible in the web nav for this account (Dating is app-only).

### Instagram / TikTok
Not observed in this session (time spent on primary tabs); confidence unchanged.
