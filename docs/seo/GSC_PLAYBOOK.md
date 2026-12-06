# Google Search Console playbook

Property: `sc-domain:meet-date-party.com` (verified). State on 2026-12-06: sitemap index submitted 5 Dec and read
successfully, 77,594 pages discovered, Page indexing still "processing", 27 impressions, 1 click, average position
9.7. Enhancements reports exist for Events and Breadcrumbs.

What this can and cannot do: everything below helps Google find, understand and trust the pages. It does not
guarantee indexing or rankings. A new domain with no links and no traffic usually takes weeks to months before
Google indexes most pages, and Google decides which ones it keeps. Expect many event pages to stay
"Discovered – currently not indexed" for a while. That is normal for a young site and is not an error.

## Weekly checks (Mondays, about 15 minutes)

1. **Pages** (Indexing › Pages). Write the indexed / not-indexed totals in the log below. Open each reason:
   - "Not found (404)" and "Page with redirect": expected for finished events (cleanup deletes them, and
     `/events/<slug>` 301s to the city page through `EventTombstone`). No action.
   - "Excluded by 'noindex' tag": expected for thin events, thin venues, organizers or artists with no upcoming events,
     and things-to-do pages under their minimum (3 items; 5 for topic × timeframe hubs).
   - "Discovered/Crawled – currently not indexed": normal while the site is new. Act only if a *hub* page
     (`/things-to-do/...`, `/cities/...`) sits there for more than 4 weeks: open it in URL Inspection and check
     that "Live test" shows the page content and the right canonical.
   - "Duplicate without user-selected canonical" or "Alternate page with proper canonical": open the URL. The canonical
     must be the apex `https://meet-date-party.com/...` with no query string and no trailing slash.
   - "Soft 404": a list page that shows almost nothing. Check that it is a hub under its minimum; those should
     already be noindex. Anything else is a bug: note the URL in `docs/seo/SEO_AUDIT_2026-12.md`.
2. **Enhancements › Events**: invalid items must be 0. If not, open one example and run it through the Rich
   Results Test (https://search.google.com/test/rich-results). The offline check in
   `tests/seo-rich-results.test.ts` mirrors the required fields; add the failing case there.
   Warnings for missing `organizer`/`performer` are expected when the source gives neither. We do not invent them.
3. **Enhancements › Breadcrumbs**: invalid items must be 0.
4. **Core Web Vitals**: there will be no field data until Chrome UX Report has enough visits. Until then, use
   Lighthouse (see `docs/audit/PERFORMANCE_AUDIT.md`).
5. **Performance › Search results**: filter by page `/things-to-do/` and by `/events/`. Note queries with
   impressions but position over 10. Those are the pages most worth improving (copy, internal links).
6. **Sitemaps**: the index status should be "Success". A child sitemap with "Couldn't fetch" for more than 3 days
   needs checking with `curl -A Googlebot https://meet-date-party.com/sitemaps/sitemap/<file>.xml`.

## Daily request-indexing queue

The queue lives in `docs/ops/SEO-DAILY.md` (the brief called it `docs/seo`; it was never moved). It is a manual list
of about 10 URLs a day, entered by hand in URL Inspection › "Request indexing".

- **Is it within Google's limits?** Yes. Google does not publish an exact number. The "Request indexing" button has
  a per-property daily quota, around 10 to 12 URLs in practice, and shows "Quota exceeded" when it runs out. The
  queue already says to stop at that dialog. It uses only the Search Console UI, not an API, so it does not misuse
  the Indexing API.
- **Does it work?** Partly. On 2026-12-05 the quota was already used up, so nothing from the list has been logged
  as requested yet (see the log there). Requesting indexing only adds a URL to the crawl queue. It does not
  promise indexing.
- **What to request**: hubs first (city, this-weekend, tonight and topic pages, and from now on the
  topic × timeframe hubs such as `/things-to-do/berlin-de/nightlife/this-weekend`). Do not use it on single
  event pages. They expire within days, and the sitemap and hub links cover them.
- **Never** use the Google Indexing API. It is only for JobPosting and BroadcastEvent pages.

## Resubmitting the segmented sitemap index (once this release is live)

The index URL stays `https://meet-date-party.com/sitemap.xml`. The files inside it change: events are now split
by city and month (`events_<city>_<yyyy-mm>_<n>.xml`), and `organizers-*` and `artists-*` are new.

1. Check that the deploy is live:
   `curl -s https://meet-date-party.com/sitemap.xml | grep -c events_` should print a number above 0.
2. Search Console › Sitemaps › enter `sitemap.xml` › Submit. Do this once. Google will re-read it on its own after that.
3. After 2 to 3 days, check that the child files show "Success". The old `events-0..3.xml` entries can stay. They
   still return valid sitemaps, and they drop out once Google sees that the index no longer lists them.
4. Bing: Bing Webmaster Tools › Sitemaps › Resubmit (or wait; IndexNow already pushes changed URLs).

## Log

| Week of | Indexed | Not indexed | Events valid/invalid | Breadcrumbs valid/invalid | Impressions | Clicks | Notes |
|---|---|---|---|---|---|---|---|
| 2026-12-06 | processing | processing | 37 / 0 | 22 / 0 | 27 | 1 | avg. position 9.7 |
