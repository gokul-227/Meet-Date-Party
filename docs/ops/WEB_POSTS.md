# From around the web

Public posts about going out (concerts, parties, clubs, festivals, dance, food, dating and meeting people) from
outside sources whose terms allow showing a title, a short excerpt and a link. They are never shown as posts of our
members.

Code: `src/lib/web-posts/` (parse, filter, import, read, sources), API `src/lib/discovery/handlers/web-posts.ts`,
staff `src/lib/admin/web-posts.ts` and `src/components/admin/web-posts.tsx`, cards
`src/components/web-posts/web-posts.tsx`. Tables `WebFeed`, `WebPost`, `WebBlock` (migration `20270101090000_web_posts`,
additive; rollback `DROP TABLE "WebPost", "WebFeed", "WebBlock";`).

## What people see

- Every card says **From <source>**, then the author as the source gives it, the date, the title (opens the original in
  a new tab), an excerpt of at most 280 characters and the credit line. "Not a Meet-Date-Party member post."
- No images, no likes, no comments, no fake accounts.
- Where: `/discover/web` (all posts, topic chips, `?city=` and `?topic=`), a block on Home (`/home`), the Discover hub,
  city pages (only posts that clearly name the city), the nightlife guide (topic nightlife), and a "From around the
  web" chip on `/feed`. The `/things-to-do` topic pages are owned by another workstream and were not changed.
- Signed-out visitors can read everything. Actions ask them to sign up first.
- Actions: **Discuss** (a normal public member post with the title, "From <source>" and the link), **Share with a
  community** (the same, in a community the member belongs to), **Plan an outing around this** (opens the outing form
  with the title), **Report** (common report API, target `WEBPOST`), **Hide** (this browser only).

## Search engines

The posts are loaded in the browser from `GET /api/web-posts`, which answers with `X-Robots-Tag: noindex`;
`/discover/web` is `noindex, follow`; outside links carry `rel="nofollow ugc"`. Nothing here goes into a sitemap or
structured data.

## Sources and terms (read 2027-01-01)

| Source | Default | Terms and why | Credit shown |
| --- | --- | --- | --- |
| mastodon.social hashtag timelines (#livemusic, #concert, #gig, #konzert, #concierto, #festival, #musicfestival, #nightlife, #techno, #clubbing, #dancing, #salsa, #streetfood, #foodie, #party, #rave, #housemusic, #karaoke, #liveband, #openmic, #standupcomedy) | On | https://mastodon.social/terms (effective 2026-08-31): "Anyone, or any computer, might access your Content via RSS aggregators and readers, embed your Content in web pages and other media, or index and store your Content". The terms bind registered users only. The server's `timelines_access.hashtag_feeds` must be public (checked each day). | "Public post on Mastodon", author name and profile link |
| mastodon.online hashtag timelines (#livemusic, #concert, #festival, #nightlife, #techno, #streetfood, #karaoke, #openmic), every 4 h | On | Same operator (Mastodon GmbH) and the same sentence in https://mastodon.online/terms (effective 2026-08-31, read 2027-01-02). New terms announced for 2027-01-22: read them again. `timelines_access.hashtag_feeds` public (checked each day). | "Public post on Mastodon", author name and profile link |
| Global Voices, arts and culture feed | On | https://globalvoices.org/about/global-voices-attribution-policy/ (updated 2025-04-09): CC BY 3.0, "even commercially"; link the original story, name the author, link the licence, say if changed. Photos from other creators are not covered, so none are shown. | "Global Voices, CC BY 3.0, shortened" |
| Lemmy (lemmy.world: concertsph, rennes_concerts, concerts@lemmy.ml, glastonburyfestival@feddit.uk, music) | On (owner, 2027-01-02) | https://legal.lemmy.world/tos/: "Users are allowed to use any provided method to interact with Lemmy.World, as long as it is in good faith." No licence is stated for members' posts; title, short excerpt and link only. | "Public post on Lemmy" |
| The Conversation, arts feeds (Africa, Australia, Canada, UK, US) | On (owner, 2027-01-02) | https://theconversation.com/republishing-guidelines: CC BY-ND 4.0, ads allowed, extracts with "Read the full article on The Conversation" allowed. But authors must be credited with their institution, "You can't systematically republish all of our articles", and republishers use their page counter. We show title, extract and link only, with every author and institution. | "Read the full article on The Conversation (CC BY-ND 4.0)" |

Not used, with the reason:

- **Reddit**: the Data API needs a registered app and OAuth and does not allow keyless commercial reuse
  (https://redditinc.com/policies/data-api-terms, as recorded in the Remote AI Platform source review). The page
  refused automated reading on 2027-01-01, so it could not be read again; not used until it is.
- **Instagram and Facebook**: no public hashtag reading without a registered Meta app and App Review; the Platform
  Terms (https://developers.facebook.com/terms/) grant only what they license expressly. No scraping.
- **TikTok**: the terms (https://www.tiktok.com/legal/page/global/terms-of-service/en) forbid using "automated scripts
  to collect information"; the Research API (https://developers.tiktok.com/products/research-api/) is only for
  non-commercial academic researchers.
- **X (Twitter)**: the API needs a developer account (https://developer.x.com/en/developer-terms/agreement-and-policy);
  both that page and https://x.com/en/tos answered "402 Payment Required" to automated reading on 2027-01-01. Not
  used.
- **Bluesky**: the terms (https://bsky.social/about/support/tos) say nothing for or against outside readers, and the
  API documentation could not be read on 2027-01-01. Left for a later check.
- **Wikinews**: closed by the Wikimedia Foundation on 2026-05-04 (https://meta.wikimedia.org/wiki/Wikinews).
- **Wikivoyage**: CC BY-SA 4.0 travel guides, not posts; city guides already exist elsewhere in the product.

A new feed is added only in `src/lib/web-posts/sources.ts`, by code review, with its licence, credit line and the terms
page that was read. `seedWebFeeds()` adds missing rows on the next run and never changes or re-enables a row staff
edited or switched off.

## What is kept and what is dropped

- Kept per post: title, excerpt (at most 280 characters), author display name and profile link as the source gives
  them, original link (canonical, tracking removed), date, language, topics, cities named. Never e-mail addresses,
  never images, never the full text.
- Dropped: Mastodon boosts, replies, bots, sensitive posts and authors who opted out (`discoverable: false`,
  `indexable: false`, `noindex: true`); Lemmy NSFW, bot and removed posts; 18+ content, hate, pure advertising,
  politics, gossip about people, hashtag spam; posts that name none of our topics; staff block list words, web
  addresses and authors, and the words in Configuration → blocked terms. At most two posts per author per refresh.
- Cities: a capitalised whole-word name or a hashtag, among cities of at least 250,000 people, skipping names that
  are also common words (Nice, Split, Reading ...).

## Importer

Runs in the job worker (`scripts/job-worker.ts`) every 15 minutes while no refresh is queued: at most six due feeds,
one after another under one database lock (so one import at a time on the server). Per feed: robots.txt (RFC 9309),
at least 2 seconds between requests to one host, ETag / Last-Modified, bodies over 3 MB refused, at most `maxItems`
posts read. Failures back off from 30 minutes to a day; ten failures in a row switch the feed off. robots.txt that
says no, or a Mastodon server that closes its hashtag timelines, switches the feed off.

Posts the source deleted (missing from a newer answer that covers their date) are removed at the next refresh. Posts
older than 30 days are deleted; the table never holds more than 20,000 rows.

## Off switches

- Whole importer: `WEB_POSTS=off` in the worker's environment. Stored posts stay until they are 30 days old; switch
  the feeds off in the console to hide them at once.
- One feed: Admin → Sources and imports → From around the web → Feeds → Switch off (hides its posts at once).

## Moderation

- Members report a post; three open reports hide it until staff decide (Moderation → Social reports, type "From the
  web"). "Remove" there hides the post for good.
- Staff: Admin → From around the web → Posts (hide, show again, open reports) and Block list (web address with
  subdomains, author profile link or exact name, word). Adding a block deletes matching stored posts at once.
- Every staff action writes an audit log row.
