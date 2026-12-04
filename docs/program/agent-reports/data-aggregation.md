# Data aggregation agent report (Phases 5–6, PART 6)

## Implemented
- **Connector framework** `src/lib/aggregation/`: `types.ts` (Connector contract, zod Normalized{Venue,Event,City}), `http.ts` (polite fetch: UA `MeetDateParty-dev-import/0.1`, per-host interval, timeout, retry/backoff on 429/5xx with Retry-After), `pipeline.ts` (job runner, metrics, ImportError, DataSource lastSyncAt/lastStatus/nextSyncAt, advisory lock), `persist.ts` (upserts with sourceKey+attribution; city = hint or nearest City ≤ 50 km), `hash.ts` (content hash, created/updated/unchanged), `dedupe.ts` (trigram + PostGIS < 150 m for venues; city + ±30 min + title for events → DuplicateCandidate), `merge.ts`, `crypto.ts` (AES-256-GCM, DATA_SOURCE_SECRET, refuses when unset), `text.ts`, `registry.ts` (connectors + seed rows).
- **Connectors**: geonames-cities, osm-overpass, wikidata-cities, ticketmaster, ical (own RFC 5545 parser), paris-quefaire (verified live), nyc-parks-events (verified live but stale, seeded disabled).
- **CLI** `scripts/import-sources.ts` (`--seed-sources`, `--run <key> [--param k=v]`), **worker** `scripts/worker.ts` (WORKER_INTERVAL_SECONDS, advisory lock, SIGTERM, JSON logs). package.json: `worker`, `import:sources`.
- **Admin API** `src/lib/discovery/handlers/sources.ts` (prefix `admin-sources`, admin() everywhere, audits every mutation):
  GET `admin-sources`, GET `admin-sources/connectors`, POST `admin-sources` (create), POST `admin-sources/seed`, GET `admin-sources/:id|key`, POST `admin-sources/:id/update`, POST `admin-sources/:id/key` ({apiKey}|{clear:true}), POST `admin-sources/:id/run` (202, non-blocking, 409 if running), GET `admin-sources/:id/records`, GET `admin-sources/jobs[?sourceId&status&page]`, GET `admin-sources/jobs/:id`, GET `admin-sources/duplicates[?status&entityType]`, POST `admin-sources/duplicates/:id/merge|dismiss`, GET `admin-sources/coverage[?sourceKey]`, GET `admin-sources/geo`.
- **UI** `src/components/admin/sources.tsx` exports `AdminSources({ route })` for /admin/sources, /admin/imports, /admin/duplicates, /admin/geo (toggles, interval, key set/clear, run now with polling, job stats/failures, side-by-side duplicate merge/dismiss, coverage, gazetteer, record browser). Styles in `src/app/discovery-data.css`.
- Docs: `docs/data-sources/CONNECTOR_GUIDE.md` (including the Geofabrik + osm2pgsql production runbook).

## Real imports run locally (2026-12-04)
- geonames-cities: SUCCEEDED, 34,213 cities created (cities15000, pop ≥ 15,000), 252 countries, 3,865 regions, 30/30 featured cities found by name+country (Zurich's slug is `zuerich-ch`, from the GeoNames asciiname). 0 failures, 34 s.
- osm-overpass (radius 5 km; BAR, PUB, NIGHTCLUB, MUSIC_VENUE, COWORKING):
  - Berlin: 1,191 venues created. The first attempt also included CAFE and failed with Overpass HTTP 502 (overloaded).
  - London: 1,984 venues created.
  - New York: three attempts failed (Overpass 504, 502, and the kumi mirror returned non-JSON). A retry at a **4 km** radius succeeded with 717 venues.
  - Total 3,892 venues, 0 cross-source duplicates (only one venue source so far), 0 adult venues.
- Not run: wikidata-cities, paris-quefaire, ical, ticketmaster (no key, and DATA_SOURCE_SECRET is not set in .env), nyc-parks-events (no upcoming data).
- The local DB went down mid-session and was restarted with `node scripts/local-db.mjs`.

## Tests
- `npx vitest run tests/aggregation.test.ts`: 21 passed (iCal parser, OSM mapping, Ticketmaster mapping, Paris/Wikidata mapping, hash/incremental, duplicate scoring, encryption round-trip, helpers). All fixtures are handcrafted and labelled.
- `npx tsc --noEmit`: no errors in my files. `npx eslint` on my files: clean.

## Known gaps
- The admin API and UI were not exercised in a browser (no dev server allowed). That is for the architect's e2e.
- The Ticketmaster daily budget counter only lives in memory for one process.
- Incremental re-import ("unchanged" path) is covered by unit tests but was not re-run live against Overpass, to save load on the public instance.
- The worker needs DATA_SOURCE_SECRET in its env for key-based sources.
- Cross-source event dedupe does not link imported events to Venue rows (`venueId` is null). It matches by city instead.
