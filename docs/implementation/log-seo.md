# SEO wave (2026-12-06/07)

Owner scope: `src/lib/seo.ts`, sitemap/robots/OG/IndexNow routes, JSON-LD builders, metadata on event, venue, city,
things-to-do, organizer and artist pages (metadata only), and the Search Console/IndexNow scripts. Nothing is
committed. Findings, fixes and before/after: `docs/seo/SEO_AUDIT_2026-12.md`. Weekly routine:
`docs/seo/GSC_PLAYBOOK.md`.

## Files changed

- `src/lib/seo.ts`: `isoWithOffset`, `eventTitle`, `eventMetaDescription`, `loadOrganizer`, `loadArtist`,
  `profileJsonLd`, `listingJsonLd`; event JSON-LD dates and images; nested venue events removed; OG cards on listings
  and communities; organizer/artist metadata; `LISTINGS` exported.
- `src/components/seo-summary.tsx`: home and listing city-guide links and ItemList, organizer/artist summaries, extra
  internal links on event, venue and city pages.
- `src/lib/things-to-do.ts`, `src/lib/things-to-do-server.ts`, `src/app/things-to-do/landing.tsx`,
  `src/app/things-to-do/[city]/[topic]/[when]/page.tsx` (new): topic × timeframe hubs and the `free` topic.
- `src/app/og/[...path]/route.tsx`: cards for hubs, listings, communities, organizers, artists and `/og/site`.
- `src/lib/sitemap.ts`, `src/app/sitemaps/sitemap/[file]/route.ts`: city/month event files, organizers and artists.
- `src/lib/jobs/refresh.ts`: IndexNow covers venues, cities and removed events (only the IndexNow block changed).
- `src/lib/slack-ops.ts`: the sitemap section count understands the new file names (one line).
- `scripts/indexnow-submit.ts`: reads both file-name schemes.
- `src/app/[[...slug]]/page.tsx`: home OG/Twitter image (metadata only).
- `tests/seo-rich-results.test.ts` (new): 16 tests.
- Docs: `docs/seo/SEO_AUDIT_2026-12.md`, `docs/seo/GSC_PLAYBOOK.md`, `docs/ops/SEO.md` (sections, IndexNow wiring),
  `docs/audit/PERFORMANCE_AUDIT.md` (Lighthouse table).

## Verification

typecheck ok · lint 0 errors · tests 584/584 · build ok · live/local audit script and Lighthouse (see the audit doc).

## QUESTIONS FOR OWNER

1. **Deploy, then resubmit the sitemap** (after you approve the deploy): Search Console › Sitemaps › submit
   `sitemap.xml` once. Check: `curl -s https://meet-date-party.com/sitemap.xml | grep -c events_` > 0.
2. **Bing Webmaster Tools.** It is free, and the coordinator can do this in your Chrome. Approve these steps:
   1. Open https://www.bing.com/webmasters and sign in with the Microsoft account you want to own the site.
   2. "Import your sites from Google Search Console" › Continue › allow read access to Search Console › select
      `meet-date-party.com` › Import. This verifies the site and imports `sitemap.xml`, with no DNS change.
      (If the import is refused: "Add your site manually" › verify by DNS CNAME in your DNS provider.)
   3. Sitemaps › confirm `https://meet-date-party.com/sitemap.xml` shows Success, or click Resubmit.
   4. Configuration › IndexNow: confirm that submissions from the key show up (the key is already live at
      `/<INDEXNOW_KEY>.txt`; no new key needed).
   5. Optional: Settings › add a second user, so the account is not tied to one login.
   The docs say Bing was "imported from Search Console" on 2026-12-05. If it is already done, only steps 3 and 4 remain.
3. **Request-indexing queue**: the next free daily quota should go to the new hubs. Add, for example,
   `/things-to-do/berlin-de/nightlife/this-weekend` and `/things-to-do/paris-fr/free/tonight` to Day 2/3 in
   `docs/ops/SEO-DAILY.md`? Say yes and I will edit the list. Today the hub URLs depend on live counts.
4. **"All events in <city>" archive** (paginated, server-rendered): needed to get every event within 3 clicks of
   home. It is a new public page type and design. Should it be built, and by which owner?
5. **Family & kids category** (from the events wave) would also give better hubs ("Family events in X this weekend").
