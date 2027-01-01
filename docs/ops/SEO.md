# SEO and search engine indexing

## Sitemaps (Google, Bing and everyone else)

- `/sitemap.xml` is a sitemap index (`src/app/sitemap.xml/route.ts`). It lists one file per section chunk,
  served at `/sitemaps/sitemap/<section>-<n>.xml` (`src/app/sitemaps/sitemap/[file]/route.ts`).
- Sections: `pages`, `cities` (cities with upcoming events or venues), `events` (public, non-adult, not yet
  ended; one file per city and start month: `events_<city>_<yyyy-mm>_<n>.xml`), `venues` (active, non-adult),
  `communities` (public), `guides` (things-to-do pages incl. topic × timeframe hubs), `organizers` and `artists`
  (only with upcoming events). Data and rules: `src/lib/sitemap.ts`. The old `events-<n>.xml` files are still
  served but no longer listed.
- Each chunk holds at most 10,000 URLs (`SITEMAP_CHUNK`); a new chunk appears automatically as data grows.
  Empty sections are left out of the index.
- `lastmod`: per URL it is the row's `updatedAt`. In the index it is the newest `updatedAt` in the section;
  for `events` and `cities` it is never older than the start of the current UTC day, because finished events
  are deleted every day. Static pages have no lastmod.
- `robots.txt` (`src/app/robots.ts`) points at `/sitemap.xml`.
- Registered in Google Search Console (`sc-domain:meet-date-party.com`) and Bing Webmaster Tools (imported
  from Search Console). Both re-read the index on their own; resubmit only after a URL scheme change.
- Google's Indexing API only supports JobPosting and BroadcastEvent pages. Do not use it for events.

## IndexNow (Bing, Yandex, Seznam, Naver)

- Key: `INDEXNOW_KEY` (32 hex chars) in `.env.production.local` and on Render. The key file is served at
  `https://meet-date-party.com/<key>.txt` (rewrite in `next.config.ts` to `src/app/indexnow-key/[key]/route.ts`).
- Library: `src/lib/indexnow.ts`. `submitIndexNow(urls)` posts to `api.indexnow.org` in batches of 10,000,
  never throws, and returns per-batch status (200/202 accepted, 422 bad key/host, 429 throttled).
  Helpers `eventUrl(slug)`, `venueUrl(slug)` and `cityUrl(slug)` build absolute URLs.
- Full resubmission (all sitemap URLs):

  ```sh
  set -a; . ./.env.production.local; set +a
  DATABASE_URL="$NEON_URL" APP_URL=https://meet-date-party.com npx tsx scripts/indexnow-submit.ts [--dry-run] [--section events]
  ```

### Wired into the refresh job (2026-12-07)

`src/lib/jobs/refresh.ts` submits, after each run: events created/updated in the run, venues updated in the run,
the city pages of both, and events the cleanup deleted in the run (from `EventTombstone`). The result is stored in
`JobRun.details.indexNow` and shown in the admin platform page and the Slack SEO report.

### Original plan (kept for reference)

The 2-hourly job (`src/app/api/jobs`, owned by the aggregation/cleanup work) should, at the end of each run:

1. Collect the slugs of events and venues it created or updated in that run, plus the slugs of the cities those
   rows belong to, and the slugs of events it deleted as finished.
2. Call `submitIndexNow([...events.map(eventUrl), ...venues.map(venueUrl), ...cities.map(cityUrl)])` once,
   after the import and cleanup steps (deleted URLs are fine: engines see the 404 and drop them).
3. Log the returned `submitted` count and any batch with `ok: false` to the existing Slack summary.

Only submit URLs that actually changed; resubmitting unchanged URLs repeatedly can get the key throttled.

## Structured data (Rich Results Test)

- Event pages emit one `Event` node plus a `WebPage` (attribution) and a `BreadcrumbList` (`src/lib/seo.ts`).
  The `WebPage` references the Event only through `mainEntity`; adding `about` too made Google report the same
  Event twice. Events without a listing photo use the dynamic card `/og/event/<slug>` as `image`.
- JSON-LD is the only structured data. Do not add microdata (`itemScope`/`itemProp`) to the event or venue
  components: Google merged it into a second, incomplete Event item.
- Remaining non-critical warnings: `organizer` and `performer` (optional; we do not invent them).
- The `Event` node is emitted only for a real, public, physical event (`eligibleEvent`) whose licence allows the copy
  (`reuseAllowed` in `src/lib/reuse.ts`): created on the site, from a member's own connected calendar, or from a
  source staff marked `commercialUse = ALLOWED` in /admin/sources. UNVERIFIED and RESTRICTED sources (for example
  Ticketmaster until its terms are read) keep their page, breadcrumb and credit line, but no `Event` rich result.

## Public feeds outside our pages

Same licence rule (`src/lib/reuse.ts`), physical public events only, long-running listings left out, credit line in
every entry. Both are `noindex` and cached (1 h browser, 6 h Cloudflare, ETag with 304), plus 30 min in memory.

- City calendars: `/calendar/<city>.ics` and `/calendar/<city>/<topic>.ics` (topics from `src/lib/things-to-do.ts`),
  next 60 days, at most 250 events (`src/lib/city-feed.ts`, `src/app/calendar/[...parts]/route.ts`). Share-alike
  sources (ODbL, CC BY-SA) are left out: a calendar file is a copy of the data (licence matrix rule 2). City pages
  link to it as webcal://, Google Calendar and a plain download (`src/components/city-feeds`).
- Widget: `/embed/<city>` is a small HTML page for an iframe: next 7 days, at most 8 events, no script, no cookie,
  no outside requests, links open our pages in a new tab. It is the only path any site may frame
  (`next.config.ts` rule `/embed/:city`, `EMBED_POLICY` in `src/lib/csp.ts`; the proxy leaves it alone via
  `src/lib/edge-cache.ts`). City pages have a copy-the-code box.

## Page rules (src/lib/seo.ts)

- Titles: `fitTitle()` picks the first candidate that fits 60 characters with " | Meet-Date-Party", else one
  without the suffix. Landing pages target "things to do in X this week/weekend", "X events tonight" and
  "concerts in X". City guide pages (`/cities/x`) target "X events, nightlife and venues" so they don't compete
  with `/things-to-do/x`.
- Descriptions: listings without a description get a facts-only paragraph (`src/lib/seo-descriptions.ts`) built from
  the category, venue, address, date, price, organizer, line-up and similar-event counts. It is used in the meta
  description and JSON-LD and is shown on the page itself (`autoDescription` from the API). No invented claims.
- Thin pages are `noindex, follow` and left out of the sitemap: events with no venue and no address; venues
  with no name, or with neither an address nor upcoming events.
- Deleted events: the cleanup job writes `EventTombstone(slug, citySlug)`; `/events/<slug>` then 301s to
  `/cities/<city>`. Tombstones are pruned after 180 days. Unknown slugs return a real 404.
- One `<h1>` per page: the hidden server summary (`src/components/seo-summary.tsx`) uses `<h2>`, since the visible
  page already has the `<h1>`.
- Hosts: `www.` 301s to the apex (src/proxy.ts); the admin host is `noindex` and its robots.txt disallows all.
- `/things-to-do/<city>/this-weekend`: the weekend roundup (Saturday and Sunday, local time), regenerated from live
  data on every request, in the sitemap when it has at least 3 events.
- The image sitemap extension lists the listing photo, or the OG card for events without one.
- Daily request-indexing queue: docs/ops/SEO-DAILY.md.

## Status log

- 2026-12-05: `/sitemap.xml` resubmitted in Search Console (index: Success, 17,042 discovered from the previous
  read; the 12 child files were queued and show "Couldn't fetch" with no "Last read" until Google fetches them;
  all return 200 `application/xml` to a Googlebot user agent). Request-indexing quota was already used up for the
  day. IndexNow: all 76,633 sitemap URLs submitted, 8 batches, all HTTP 200.
