# SEO audit, December 2026

Scope: every imported record type (events, venues, cities, categories/topics, communities, organizers, artists,
things-to-do pages). Budget $0. Method: 32 URLs sampled from the live sitemap (`/sitemaps/sitemap/*.xml`) on
2026-12-06, covering every section, fetched with a Googlebot user agent and checked by a script for status,
title/description length, canonical, robots, OG/Twitter, `<h1>` count, internal links and JSON-LD validity. The
same checks were then run on a local production build of the fixes. Lighthouse results are in
`docs/audit/PERFORMANCE_AUDIT.md`.

This work makes pages easier to crawl, understand and show as rich results. It cannot promise indexing or
positions. Those depend on Google, on competition and on links the site does not have yet.

## Live sample (before)

| Type | URLs | Status | Title ≤60 | Desc ≤155 | Canonical | OG image | h1 | JSON-LD |
|---|---|---|---|---|---|---|---|---|
| Home, /discover, /events, /nightlife, /organizers | 5 | 200 | 4/5 (/discover 61) | 5/5 | yes | **none** (summary card) | 1 | valid; no ItemList on listings |
| City (`/cities/x`) | 1 | 200 | yes | yes | yes | yes | 1 | City, CollectionPage+ItemList, Breadcrumb |
| Event (`/events/x`) | 8 | 200 | yes | yes | yes | yes | 1 | valid Event; **dates in UTC "Z"**, single image (OG card or a source photo of unknown size) |
| Venue | 8 | 200 | yes | yes | yes | yes | 1 | LocalBusiness subtype; **nested Event stubs with no location/image** |
| Community | 1 | 200 | yes | yes | yes | **none** | **0** | Breadcrumb only |
| Things-to-do (city/topic/tonight/weekend) | 9 | 200 | yes | yes | yes | yes | 1 | CollectionPage+ItemList+Breadcrumb |
| Organizer / artist detail | n/a | 200 | **generic title**, no description | | | | | **none**, and **absent from the sitemap**; unknown slugs returned 200 |

Other findings:
- Event titles: when a long name did not fit with the date, the title fell back to the bare name (no date, no
  place), so recurring listings shared one title.
- Event meta descriptions were the source text only. Recurring dates of the same listing had identical descriptions.
- Sitemap: events were chunked by row id (`events-0..3`), not by city or month. Organizers and artists were missing.
  Otherwise fine: index + 13 files, under 50k per file, lastmod present, only indexable URLs.
- IndexNow: the key file worked (200, served by a route from `INDEXNOW_KEY` rather than a file in `/public`, so the
  key is not in git). The refresh job pinged only created/updated events. Removed events, venues and city pages
  were not sent.
- Crawl depth: home linked to listing pages only. City guides were reached through `/cities` or `/things-to-do`.
  There were no topic × timeframe hub pages.
- Search Console queue (`docs/ops/SEO-DAILY.md`): the process is sound and within the manual quota, but no URLs had
  been requested yet (quota already used on 2026-12-05).
- Expired events: already handled. The cleanup deletes them, `/events/<slug>` 301s to the city page through
  `EventTombstone`, and unknown slugs return 404. Thin events and venues are `noindex, follow` and left out of the sitemap.
- hreflang: not relevant. The site is English-only with one URL per page.

## Fixes

| Area | Change | Files |
|---|---|---|
| Event rich results | `startDate`/`endDate` with the local UTC offset (`2026-12-12T23:00:00+01:00`); `endDate` only when after start; `image` = source photo **plus** the 1200×630 card, so there is always one image ≥1200 px wide | `src/lib/seo.ts` (`isoWithOffset`, `eventJsonLd`) |
| Event titles | `<Event> – <Venue>, <City> · <Day Date>`, dropping venue then city to fit 60; long names are clipped so the date stays | `eventTitle` |
| Event descriptions | Lead with date, venue, city ("· free entry" when free), then the listing's own text, ≤155. Recurring dates get unique descriptions. Facts-only auto text for empty sources is unchanged (`seo-descriptions.ts`) | `eventMetaDescription` |
| Venue JSON-LD | Removed nested Event stubs (they would show up as incomplete Event items); events stay linked in the HTML | `venueJsonLd` |
| Organizers / artists | Metadata (title, description, canonical, OG), `noindex, follow` without upcoming events, 404 for unknown slugs, JSON-LD (Organization / PerformingGroup + ProfilePage + ItemList + Breadcrumb), server-rendered list of upcoming events, sitemap sections | `seo.ts` (`loadOrganizer`, `loadArtist`, `profileJsonLd`), `seo-summary.tsx`, `sitemap.ts` |
| Listing pages | OG card `/og/page/<listing>`; CollectionPage + ItemList of the busiest city guides; server-rendered links | `seo.ts` (`listingJsonLd`), `seo-summary.tsx`, `og/[...path]` |
| Home | OG card `/og/site`; links to `/things-to-do` and the 12 busiest city guides | `[[...slug]]/page.tsx` (metadata only), `seo-summary.tsx` |
| Community | OG card `/og/community/<slug>` | `seo.ts`, `og/[...path]` |
| /discover | Title shortened to 59 characters | `seo.ts` |
| Hubs (new) | `/things-to-do/<city>/<topic>/<tonight|this-weekend>`, e.g. "Nightlife in Berlin this weekend" or "Free events in Helsinki today". Server-rendered, unique copy built from counts, venues and dates, ItemList JSON-LD, breadcrumbs, OG card. Indexed and in the sitemap only with ≥5 events, otherwise `noindex, follow`. New topic `free` (also `/things-to-do/<city>/free`). Linked from city guides, topic pages, `/cities/<city>` and nearby-city lists | `things-to-do.ts`, `things-to-do-server.ts` (`cityHubs`, `landingCount`), `landing.tsx`, `[city]/[topic]/[when]/page.tsx` |
| Sitemaps | Events segmented by city and start month (`events_<city>_<yyyy-mm>_<n>.xml`) with per-file lastmod (never older than today for current or past months, so files reflect cleanup deletions); `organizers` and `artists` sections; legacy `events-<n>` files still served | `src/lib/sitemap.ts`, `sitemaps/sitemap/[file]/route.ts` |
| IndexNow | After each refresh run: events created/updated, venues updated, their city pages, and events the cleanup removed in that run (from `EventTombstone`) | `src/lib/jobs/refresh.ts` |
| Internal links | Event pages link to the venue, topic guide, city week and weekend guides, organizer and artists. Venue pages link to their city guide. City pages link to their hubs | `seo-summary.tsx` |
| Tests | Offline Rich Results check (required/recommended Event fields, ISO offsets, offers, single Event per page, no invented organizer/geo/price), title/description limits, builders, sitemap names, hub URLs | `tests/seo-rich-results.test.ts` |

## After (local production build, same checks)

- 14 sample URLs (3 events, 4 hubs, 2 venues, home, /events, /discover, city, city guide): all 200, titles 33–60,
  descriptions 78–152, canonical on all, OG image on all (home included), one `<h1>` each, valid JSON-LD.
- Event example: `"MUNICIPAL MOMENTS" – Fotoausstellung im… · Mon 7 Dec`, `startDate 2026-12-07T08:00:00+01:00`,
  description "Mon 7 Dec at Rathaus Neukölln, Berlin · free entry. …".
- Hubs: 109 topic × timeframe hubs reach ≥5 events in the local data and are in `guides-0.xml` (378 URLs). Thin
  hubs (e.g. `berlin-de/lgbtq/tonight` with 2 events) are `noindex, follow`. Unknown topics or timeframes return 404.
- Sitemap index: 1,000 city/month event files plus the other sections, all under 10k URLs.
- `npm run typecheck` ok, `npm run lint` 0 errors (27 warnings, none in files changed here), `npm test` 49 files / 584
  tests pass, `npm run build` ok.

## Known limits (honest)

- **Crawl depth ≤3 is not guaranteed for every event.** Home → city guide (12 busiest cities) → event works for events
  shown on the guide and hub pages (24 per section, up to 400 loaded). Events in smaller cities are 4 clicks away
  (home → listing → city guide → event), and some events in big cities appear only in the sitemap and on their venue,
  organizer or city pages. A paginated, server-rendered "all events in <city>" archive would close the gap. It is
  not built yet, because it is a new UI surface.
- `addressRegion` is not stored for cities, so PostalAddress has locality and country only (Google accepts this).
- `organizer` and `performer` are only output when the source names them. Search Console will keep showing warnings
  (not errors) for those.
- Imported descriptions are shown as provided and credited (WebPage `creditText`, `license`, `isBasedOn`). The
  auto text adds only facts we hold. No third-party text is copied beyond what the source gives us.
- The community page `<h1>` (0 on live) belongs to the community-pages owner.
- Lab LCP on event pages (~3.6 s) is render delay on a text LCP element (JS and font), owned by the events-page UI.

## Addendum, 20 December 2026

- New indexable pages: `/ideas` and `/ideas/<city>` (only cities with enough real listings), in the sitemap and linked from home, the footer, city guides and related guides.
- `/creators` and creator profiles showed visitors and crawlers an error instead of the content. Fixed. Creator profiles now have their own title and description.
- `/`, `/creators` and `/videos` now have exactly one `<h1>`.
- One-line community descriptions are completed with the category and city.
- Private and draft events no longer show their title in `<title>`.
