# Connector guide (aggregation engine, ADR-007/ADR-008)

Code: `src/lib/aggregation/`. Admin API: `admin-sources/*` (`src/lib/discovery/handlers/sources.ts`). UI: `/admin/sources`, `/admin/imports`, `/admin/duplicates`, `/admin/geo`.

## Pipeline
`Connector.fetch(ctx)` (async iterator of raw pages) → `normalize(raw)` → zod validation (`normalizedSchema`) →
exact dedupe through `SourceRecord(sourceId, externalId)` + `contentHash` (created / updated / unchanged) →
upsert of `Venue` / `Event` / `City` with `sourceKey` + `attribution` (city = connector's `citySlug` hint, else the nearest City within 50 km) →
cross-source fuzzy check on newly created rows (venues: trigram name similarity + PostGIS distance < 150 m; events: same city, start ±30 min, title similarity) writing `DuplicateCandidate` (never auto-merged) →
`ImportJob` metrics + `ImportError` rows (max 500 per job) → `DataSource.lastSyncAt / lastStatus / nextSyncAt`.

Re-imports never change admin moderation state (`status`). "Skipped" in the UI = fetched − created − updated − unchanged − failed (records that cannot be imported: no name, cancelled, out of range).

HTTP (`http.ts`): User-Agent `MeetDateParty-dev-import/0.1`, per-host minimum interval, timeouts, retry with exponential backoff honouring `Retry-After` on 429/5xx. Error messages never contain response bodies or URLs with keys.

## Adding a connector
1. Create `src/lib/aggregation/connectors/<id>.ts` exporting a `Connector` (id, entity, defaultConfig, zod `configSchema`, license/licenseUrl/attribution/commercialUse, needsApiKey, optional `cityConfigKey`, `fetch`, `normalize`, optional `beforeRun`/`afterRun`).
2. Export pure mapping functions and unit-test them with handcrafted fixtures in `tests/aggregation*.test.ts`.
3. Register it in `registry.ts` (`CONNECTORS`; optionally a disabled row in `SEED_SOURCES`, licence from DATA_LICENSE_MATRIX.md).
4. Never fabricate records. A row exists only if a real fetch produced it.

## Operating
- Seed registry: `npx tsx scripts/import-sources.ts --seed-sources` (geonames-cities enabled, everything else disabled).
- One-off run: `npm run import:sources -- --run <key> [--param k=v ...]` (values parsed as JSON, e.g. `--param 'categories=["BAR","PUB"]'`).
- Worker: `npm run worker` (`WORKER_INTERVAL_SECONDS`, default 60). Runs due enabled sources under `pg_try_advisory_xact_lock(hashtext(key))`; SIGTERM aborts gracefully. JSON logs on stdout.
- API keys: set `DATA_SOURCE_SECRET` (≥ 16 chars, from Infisical) on web and worker. Keys are AES-256-GCM encrypted, write-only (`hasApiKey` only), decrypted only inside the import. Without the secret the API refuses to store keys (HTTP 503).
- Sources without a recorded licence refuse to run; key-based sources cannot be enabled or run without a key.

## Connectors
| id | Entity | Licence | Notes |
|---|---|---|---|
| geonames-cities | CITY | CC BY 4.0 | countryInfo + admin1CodesASCII + cities15000.zip. Slug `asciiname-cc` (then `-admin1`, then `-geonamesId` on collision), keyed on geonamesId. `minPopulation` ≥ 15000. Marks the 30 spec-6.4 cities featured by name+country lookup in the downloaded data. |
| wikidata-cities | CITY (enrich) | CC0 | SPARQL by P1566 (GeoNames id), sets wikidataId and population. Config `limit`, `featuredOnly`, `updatePopulation`. |
| osm-overpass | VENUE | ODbL | One city per run (`citySlug`, `radiusKm` ≤ 15, `categories`), one Overpass request, `endpoint` allowlisted. Dev only. |
| ticketmaster | EVENT | TM API terms | Needs key. `citySlug` (latlong+radius) or `countryCode`, ≤ 5 pages of 200, 2 req/s, 5,000/day in-process budget. Keeps purchase URL + "Event data provided by Ticketmaster". |
| ical | EVENT | per publisher | `url`, `citySlug`, `category`, `license`, `attribution`, `horizonDays`. Own RFC 5545 parser (folding, TZID, DATE/DATE-TIME, DURATION, RRULE kept as text). Requires publisher consent. |
| paris-quefaire | EVENT | ODbL | Explore API v2.1 dataset `que-faire-a-paris-` (verified live 2026-12-04, ~2,000 upcoming records). |
| nyc-parks-events | EVENT | NYC Open Data ToU | Socrata `fudw-fgrp`. Verified live 2026-12-04: fields fit but newest row is 2019-12-28, so it imports nothing upcoming. Seeded disabled. |

## Runbook: production OpenStreetMap import (Geofabrik + osm2pgsql)
The public Overpass API is for development only (fair use: well under 10,000 queries/day; we do one request per city run). Production:
1. Provision Postgres+PostGIS for a staging schema `osm` (separate from the app schema) with ~2–4× the PBF size free.
2. Download regional extracts from https://download.geofabrik.de/ (e.g. `europe/germany/berlin-latest.osm.pbf`, `europe/great-britain/england/greater-london`, `north-america/us/new-york`), verifying the `.md5`.
3. Import with osm2pgsql flex output: `osm2pgsql --create --slim --output=flex --style=mdp-venues.lua -d $OSM_DB region.osm.pbf`. The Lua style keeps only nodes/ways/areas with the tags in `OSM_SELECTORS` (`amenity=bar|pub|nightclub|cafe|restaurant|stripclub|events_venue|music_venue|concert_hall|coworking_space`, `tourism=hotel`, `office=coworking`, `leisure=beach_resort`) plus `name`, `addr:*`, `opening_hours`, `website`, `phone`, centroid.
4. Daily diffs: `osm2pgsql-replication init -d $OSM_DB --osm-file region.osm.pbf`, then a cron `osm2pgsql-replication update -d $OSM_DB -- --output=flex --style=mdp-venues.lua`.
5. Add an `osm-pg` connector whose `fetch` pages through the staging table (`ORDER BY osm_type, osm_id`), and reuse `normalizeOsmElement`/`mapOsmTags`, so externalIds (`node/123`, `way/456`) stay identical to the Overpass dev imports and SourceRecords carry over.
6. Attribution "© OpenStreetMap contributors, ODbL" on every venue page and map. ODbL share-alike: never mix OSM-derived rows into a dataset redistributed under other terms.

## Worldwide tech conferences

The [confs.tech dataset](https://github.com/tech-conferences/conference-data) collects submissions from organizers and the community. Its [MIT permission notice](https://github.com/tech-conferences/conference-data/blob/main/LICENSE.md) allows commercial use, changes and publication. Checked 2027-01-01. Keep the full notice in public/confs-tech-license.txt with copies or substantial extracts. Credit “confs.tech contributors (MIT) — /confs-tech-license.txt”. Recorded test rows come from conferences/2027/general.json with unrelated fields removed.

Seed countries, regions and cities with GeoNames, then seed the registry as above. In /admin/sources enable **Worldwide tech conferences (confs.tech)** for daily updates. Disable it there to stop future runs. No key or account is needed. Check /admin/imports for failures and /admin/duplicates for possible matches with other sources.

The importer checks this year's and next year's topic files. It requests one file at a time, at least 1.2 seconds apart per host. A warm worker can reuse small pages by ETag. The limits are 100 topic files, 1 MiB per file, 5,000 candidate rows and 100 events per batch. The first 500 unique events are taken by default. Raise maxEvents up to 2,000 if the daily run reaches the limit. Each run starts with the current year.

Only listings explicitly marked offline with an unambiguous city are eligible. The importer checks US state codes. Local midnight through 23:59 on the last day represents a date range. Check the organizer link for actual hours, venue and prices. No social accounts, images or contact fields are copied. City, title and start date identify repeats across topics. Changes to those fields can leave an older listing for staff to review. Removal upstream does not cancel a listing automatically.

## City agendas in Italy, Spain, Germany, Belgium, Korea and Japan (checked 2027-01-01)

Six more official sources. All of them are seeded **switched off**. Staff turn each one on or off in /admin/sources, as with the others. Licences and links are in DATA_SOURCE_REGISTER.md (rows 36–41). The credit line is stored on each source.

| Key | Where | How it works |
|---|---|---|
| `ods-bologna` | Bologna | Opendatasoft preset. Only events in the city itself, not online ones. A row with up to 12 listed show days becomes one event per upcoming day (id `<id>:<day>`). More days than that stay one running event. |
| `ods-castilla-y-leon` | Whole region of Castilla y León | Opendatasoft preset. Local date and time ("11:30 h."). Each event goes to the nearest city by its coordinates. |
| `ods-neuss` | Neuss | Opendatasoft preset. Times are in UTC. No coordinates, so every event goes to `neuss-de`. Spans over 120 days are left out. |
| `ods-gent` | Ghent | Opendatasoft preset. Weekly markets are listed from 2022 to 2050, so spans over 120 days are left out. |
| `seoul-culture` | Seoul | Needs a free key from data.seoul.go.kr: sign up, request the "서울시 문화행사 정보" (OA-15486) API key, then store it in /admin/sources. Reads 1,000 rows a request, newest first, up to 4,000 a run, and stops at the first page where every event has ended. The key is sent in the URL path, so errors never show the URL. |
| `tokyo-big-sight` | Tokyo | One small Shift_JIS CSV, fetched weekly with `If-None-Match`. An expo opens on its first day at the listed time and closes on its last day, earlier when marked (● 30 min, ▲ 1 h, ■ 2 h). Trade-only fairs are "business". |

Shared rules:
- **Categories.** Source labels are mapped by each preset's `categoryMap` (Opendatasoft) or by the connector (Seoul, Tokyo). Anything not mapped goes through the keyword classifier.
- **Dates.** A bare end date means the end of that day (23:59 local). This now also applies to older presets with date-only ends, such as Toulouse.
- **Duplicates.** Each source keeps its own ids, so a re-run updates the same events. Matches with other sources show up in /admin/duplicates. Seoul and Tokyo rows have no id field. Seoul uses the portal's `cultcode`. Tokyo uses the first day plus the title, so a renamed expo appears as a new event and the old one stays for staff to review.
- **Never stored:** images, organiser phone numbers, contact names.
