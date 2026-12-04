# Creator competitor analysis (Category C)

Research date: 2026-12-04. Public pages, help centres and press only. Logged-in creator dashboards and paywalled content were **not** accessed. A prior signed-in passive inspection of a fan-subscription platform shell (docs/REFERENCE_RESEARCH.md, 2026-11-18) is reused for shell IA: Home, Discover, Notifications, Messages, Collections, Subscriptions, My profile, New post; a composer with media, poll and quiz controls; posts with Like and Send tip.

## OnlyFans

| Item | Detail |
| --- | --- |
| Product / Category | OnlyFans, adult-friendly creator subscriptions |
| Core functionality | Monthly subscription per creator (creator-set price, or free); bundles (3/6/12-month discounts); promotional trials; pay-per-view (PPV) locked posts and PPV messages; tips on posts, messages and profiles; paid live streams; referrals (5% for 12 months, per help). Mass messaging to subscribers. |
| User journey | Fan: open a creator link, sign up with 18+ verification for some regions, add a card, subscribe, see the feed of that creator, unlock PPV, tip, DM. Creator: sign up, ID/KYC verification, bank details, set price and bundles, post (free-for-subs or PPV), message, then the statements/payout pages. |
| Navigation / IA | **Verified (prior passive inspection):** left nav Home, Notifications, Messages, Collections, Subscriptions, Add card, My profile, More, New post; centre feed; right rail suggestions with a "show only free" toggle. |
| UI/UX | Creator profile: cover, avatar, name and handle, stats (posts, media, likes), bio, a Subscribe button showing the price, bundle buttons, tabs Posts / Media. Locked post: blurred placeholder, padlock, "Unlock for $X". |
| Mobile | Responsive web (no native app in the iOS/Android stores); bottom nav on mobile. |
| Monetization | Platform keeps 20% of all fan payments (creator receives 80%), per the OnlyFans help/terms. Payouts after a hold period, with a minimum payout amount. |
| Unique features | PPV inside DMs; very high creator take rate; tolerant content policy (adult). |
| Features to reproduce | Creator subscription with monthly price and bundles; free-trial links; PPV posts and PPV messages; tips with an optional note; locked media served only after entitlement check (server-side); earnings ledger (gross, fee, net, pending vs available); payout request with minimum threshold and hold period; KYC gate before payouts. |
| Priority | Critical |
| Research confidence | Verified (signed-in fan view, 2026-12-04: Home feed, Collections/Subscriptions, Messages); Partially verified (shell verified 2026-11-18; fees and bundles from https://onlyfans.com/help and terms; dashboard unverified). |

## Fansly

| Item | Detail |
| --- | --- |
| Product / Category | Fansly, creator subscriptions |
| Core functionality | **Multiple subscription tiers per creator** (unlike OnlyFans' single price); follow for free; PPV; tips; media "vaults"; a For You discovery feed with tags. |
| Monetization | 20% platform fee (public docs). |
| Features to reproduce | Multi-tier creator subscriptions with tier-gated posts; free "follow" that is distinct from paid "subscribe"; tag-based discovery. |
| Priority | High |
| Research confidence | Partially verified (fansly.com help). |

## Patreon

| Item | Detail |
| --- | --- |
| Product / Category | Patreon, membership for creators |
| Core functionality | Membership tiers with benefits; free members; one-off shop items (digital products); posts gated by tier; chats/community; collections; video hosting; annual billing with discounts; gifting. |
| User journey | Fan: creator page, Join (choose tier), pay (monthly or per-creation, or annual), access posts by tier. Creator: launch the page, define tiers (price, benefits, image), publish, then insights, then payouts. |
| Navigation / IA | Creator page tabs: Home, Collections, Shop, About (partially verified). |
| Monetization | **Verified via official help centre:** creators who publish after 4 Aug 2025 pay a standard 10% platform fee. Earlier creators keep legacy plans (Pro 8% / Premium 12%, also older Lite 5%) unless they unpublish. Payment processing and payout fees are separate. |
| Unique features | Tier benefit lists; Shop for one-off products; annual memberships. |
| Features to reproduce | Tier editor (name, price, benefits, limit); tier-gated posts; free membership level; one-off digital products; annual billing option; clear fee breakdown shown to creators. |
| Priority | High |
| Research confidence | Verified (signed-in creator view, 2026-12-04: creator page, Membership setup, Explore, creator nav); Partially verified (https://support.patreon.com/hc/en-us/articles/36426991446797 , https://support.patreon.com/hc/en-us/articles/11111747095181-Creator-fees ; TechCrunch 2025-06-16). |

## Fanvue

| Item | Detail |
| --- | --- |
| Product / Category | Fanvue, creator subscriptions (AI-creator friendly) |
| Core functionality | Subscriptions, PPV, tips, AI tooling (AI messaging, voice); permits disclosed AI creators. |
| Monetization | 20% fee (public site). |
| Features to reproduce | Mandatory "AI-generated" disclosure label; creator AI-assist is optional and later. |
| Priority | Low |
| Research confidence | Partially verified (fanvue.com). |

## Ko-fi

| Item | Detail |
| --- | --- |
| Product / Category | Ko-fi, tips and small shops |
| Core functionality | One-off "buy a coffee" donations (0% platform fee on donations); memberships; shop; commissions; Ko-fi Gold subscription. |
| Features to reproduce | One-tap tip presets ($3/$5/$10) with a message; supporter wall. |
| Priority | Medium |
| Research confidence | Partially verified (help.ko-fi.com). |

## Buy Me a Coffee

| Item | Detail |
| --- | --- |
| Product / Category | Buy Me a Coffee, tips and memberships |
| Core functionality | Support button with a unit price ("coffees"); memberships; extras (digital products); 5% fee. |
| Features to reproduce | Quantity-multiplier tip UI; embeddable support widget. |
| Priority | Low |
| Research confidence | Partially verified (buymeacoffee.com/about, help). |

## Substack

| Item | Detail |
| --- | --- |
| Product / Category | Substack, paid newsletters, podcasts, Notes |
| Core functionality | Free and paid subscriptions (monthly, annual, founding member); email delivery; Notes social feed; chat; live video; recommendations network. 10% fee + Stripe. |
| Features to reproduce | "Founding member" premium tier; recommendations between creators; email digest of creator posts. |
| Priority | Medium |
| Research confidence | Partially verified (support.substack.com). |

## Fourthwall

| Item | Detail |
| --- | --- |
| Product / Category | Fourthwall, creator storefronts (merch, memberships) |
| Core functionality | Branded site builder; print-on-demand merch; memberships; digital products; integrations (YouTube, Twitch). |
| Features to reproduce | Out of core scope. A later phase could add a creator "shop" tab with digital products only. |
| Priority | Low |
| Research confidence | Partially verified (fourthwall.com). |

## Creator monetization model recommendation (synthesis)
- **Price model:** Free follow, plus up to 3 subscription tiers (Fansly/Patreon), plus bundles and trials (OnlyFans).
- **Purchases:** PPV posts and messages, tips with presets (Ko-fi).
- **Ledger:** double-entry records of gross, platform fee, processor fee and net.
- **Payouts:** balance moves from pending to available after a hold period; payout requires KYC, a minimum amount and Stripe Connect.
- **Content gating:** entitlement checks happen server-side; locked media is never serialized.
- **Compliance:** 18+ age and ID verification for adult content, with an explicit content-rating flag.

## Signed-in observation (2026-12-04)

Read-only; no tips, subscriptions, messages or posts. Creator handles and names redacted.

### OnlyFans (fan account): Verified (signed-in)
- **Desktop**: left sticky header/nav 280px (starts at x=208, so the content is centred in a ~1300px container), main 1016px. Nav: Home, Discover, Notifications, Messages (unread count in label "6 Messages"), Collections, Subscriptions, Add card, My profile, More, then a prominent "NEW POST" button.
- **Home**: inline composer at top (textbox, Add media, Add poll, Add quiz, Format text), "All" feed filter; post card: avatar/handle, relative time, body, media with Play, then React, **SEND TIP** and reaction count. Right rail: "Search posts", SUGGESTIONS carousel of creator cards with "Show only free" toggle + Refresh + "DISCOVER MORE", then EXPIRED SUBSCRIPTIONS.
- **Collections**: tabs USER LISTS / BOOKMARKS; default lists (Fans, Following, Purchased, Restricted, Blocked) showing "N users • N posts" or "empty"; "Create new list"; sort CUSTOM ORDER. Following view: filter chips **All 6 / Active 5 / Expired 1 / Attention required 1**, a user/post switch, creator cards with copy link, add-to-list, send tip, and a status button ("SUBSCRIBED FOR FREE" / "SUBSCRIBE FREE for 30 days").
- **Messages**: list header NEWEST FIRST, filter chips **All / Priority 1 / Unread 6**, search, New Message; rows show last-message preview or "Chat is empty".
- Direct URL `/my/subscriptions/active` returns a branded "Sorry, this page is not available" empty state with a back link.
- **Mobile (390px)**: left nav becomes a **57px fixed bottom bar**; main is full width.
- Statements / vault: not available on a fan account (not observed).

### Patreon (creator account, unpublished page): Verified (signed-in)
- **Desktop**: 72px icon rail "Creator navigation" (Home, Feed, Creator studio, Explore, Chats, Notifications, Create post, Your page, Your creators, Account menu). Creator studio sub-nav: Dashboard, Library, Page manager, Audience, Insights, Payouts, Moderation Hub, Promotions. "Publish page" CTA on the page header.
- **Creator page**: name heading, tabs Home / Collections / Membership, "page controls", "Customise the home page", onboarding dialog ("More ways to edit your page") and checklist cards ("Tips for your first post", "Mark completed").
- **Membership (empty state)**: "Build your paid membership" with three value-prop headings (Income you can count on / Start with what you have / Grow your creative business) and a single "Get started" CTA. Tiers not yet created, so the tier selector and checkout were not observable.
- **Explore**: "Search creators or topics", category chips (All, Pop culture, Comedy, RPGs, True crime, Art tutorials, ...) with carousel arrows, "Popular this week" carousel of creator tiles (cover, name heading, overflow menu).
- **Mobile (390px)**: rail collapses into a 48px sticky top header; single-column main.
