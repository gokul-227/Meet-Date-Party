# Daily Search Console queue

Google's "Request indexing" button (URL Inspection) has a small daily quota per property, around 10 URLs. It
resets daily (Pacific time). Use it only for the URLs that matter most. The sitemap index and IndexNow cover the
rest. **Never use the Google Indexing API**: it only supports JobPosting and BroadcastEvent pages.

How: Search Console › `sc-domain:meet-date-party.com` › paste the URL in the top search box › **Request indexing**.
Stop when the "Quota exceeded" dialog appears and continue the next day. Tick the URL off here and add the date.

Skip a URL when Inspection already says "URL is on Google" and the page has not changed much since then (the home
page was indexed on 2026-12-05).

## Day 1 (first day the quota is free after 2026-12-05)

1. https://meet-date-party.com/things-to-do
2. https://meet-date-party.com/things-to-do/berlin-de
3. https://meet-date-party.com/things-to-do/berlin-de/this-weekend
4. https://meet-date-party.com/things-to-do/berlin-de/tonight
5. https://meet-date-party.com/things-to-do/berlin-de/concerts
6. https://meet-date-party.com/things-to-do/berlin-de/nightlife
7. https://meet-date-party.com/events
8. https://meet-date-party.com/cities/berlin-de
9. https://meet-date-party.com/things-to-do/barcelona-es
10. https://meet-date-party.com/things-to-do/helsinki-fi

## Day 2

1. https://meet-date-party.com/ (only if not "on Google" with today's titles)
2. https://meet-date-party.com/things-to-do/barcelona-es/this-weekend
3. https://meet-date-party.com/things-to-do/barcelona-es/concerts
4. https://meet-date-party.com/things-to-do/helsinki-fi/this-weekend
5. https://meet-date-party.com/things-to-do/helsinki-fi/concerts
6. https://meet-date-party.com/things-to-do/nantes-fr
7. https://meet-date-party.com/things-to-do/madrid-es
8. https://meet-date-party.com/things-to-do/paris-fr
9. https://meet-date-party.com/things-to-do/london-gb
10. https://meet-date-party.com/cities/barcelona-es

## Day 3

1. https://meet-date-party.com/things-to-do/new-york-city-us
2. https://meet-date-party.com/things-to-do/los-angeles-us
3. https://meet-date-party.com/things-to-do/toronto-ca
4. https://meet-date-party.com/things-to-do/san-francisco-us
5. https://meet-date-party.com/things-to-do/chicago-us
6. https://meet-date-party.com/things-to-do/miami-us
7. https://meet-date-party.com/things-to-do/boston-us
8. https://meet-date-party.com/things-to-do/las-vegas-us
9. https://meet-date-party.com/things-to-do/berlin-de/comedy
10. https://meet-date-party.com/things-to-do/berlin-de/theatre

## Day 4 (hub pages, wave 4)

The "All events in <city>" archives are the crawl path to every event (each event is at most 3 clicks from home),
so their first pages come first. Before spending quota on a topic × timeframe hub, check that it still has at
least 5 events today (`npx tsx scripts/seo-daily-queue.ts` does this from the database).

1. https://meet-date-party.com/things-to-do/berlin-de/all
2. https://meet-date-party.com/things-to-do/barcelona-es/all
3. https://meet-date-party.com/things-to-do/helsinki-fi/all
4. https://meet-date-party.com/things-to-do/nantes-fr/all
5. https://meet-date-party.com/things-to-do/madrid-es/all
6. https://meet-date-party.com/things-to-do/paris-fr/all
7. https://meet-date-party.com/things-to-do/berlin-de/nightlife/this-weekend
8. https://meet-date-party.com/things-to-do/berlin-de/concerts/this-weekend
9. https://meet-date-party.com/things-to-do/barcelona-es/concerts/this-weekend
10. https://meet-date-party.com/safety

## Day 5 onwards

- Run `npx tsx scripts/seo-daily-queue.ts` (read-only; needs `DATABASE_URL`). It prints at most 10 URLs: the
  next archive first pages and hubs with live counts that are not yet in the log below. Request those, then log them.
- Archive pages 2 and later (`/all/2` …) are never requested: they change daily and the sitemap lists them.

- When the script has nothing left: the `/tonight` and `/this-weekend` page of each city listed above, in the same order.
- Then the topic pages (`concerts`, `nightlife`, `comedy`, `food-drink`, `art`) of the top 8 cities.
- Do not spend the quota on single event pages. They expire within days, the sitemap lists all of them, and
  Google discovers them through the city and topic pages. One exception: a big, long-running event (a festival or
  exhibition running several weeks) that Inspection reports as "Discovered – currently not indexed".

## Weekly checks (Mondays)

1. **Pages** report: look at "Crawled – currently not indexed", "Discovered – currently not indexed", "Duplicate
   without user-selected canonical", "Soft 404" and "Not found (404)".
   - Expected and fine: 404s and 301s for finished events (the cleanup job deletes them; `/events/<slug>` 301s to
     the city page through `EventTombstone`), and "Excluded by noindex" for thin venues and events.
   - Soft 404 on a city or topic page: check that it has at least 3 items (`MIN_ITEMS`); otherwise it should be
     noindex already.
   - Duplicates: check the URL in Inspection. The canonical must be the apex `https://meet-date-party.com/...`, with
     no query string and no trailing slash.
2. **Sitemaps**: the index should say Success. The number of discovered pages moves with the event count.
3. **Enhancements › Events / Breadcrumbs**: invalid items must be 0. "Missing organizer/performer" warnings are
   expected when the source gives neither (we do not invent them).
4. **Core Web Vitals**: field data shows up once Chrome UX Report has enough traffic.
5. **Bing Webmaster Tools** (`https://www.bing.com/webmasters`): Sitemaps shows Success. IndexNow submissions run
   from the refresh job; for a manual full run see docs/ops/SEO.md.

## Log

| Date | Requested | Notes |
|---|---|---|
| 2026-12-05 | none | Quota already used up ("Quota Exceeded" on the home page). The home page is indexed. Sitemap index: Success, 79,696 discovered. Events: 37 valid, 0 invalid. Breadcrumbs: 22 valid, 0 invalid. The Page indexing report still says "Processing data". |
