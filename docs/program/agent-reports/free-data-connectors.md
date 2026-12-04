# Free data connectors agent (2026-12-04)

## Implemented
- `src/lib/aggregation/classify.ts`: a rule-based, multilingual (EN/FR/ES/CA/DE/IT/FI) event classifier. It maps a title plus source categories onto the taxonomy and covers hackathon, AI, startup, developer/tech meetups, conference, networking, corporate, college/school, speed dating, singles, techno, DJ, music festival, concert, nightlife, cultural festival, film, theatre, art, food, sports, workshop, travel, social and community.
  - LGBTQ+ events get the category `lgbtq` and the tag `lgbtq`.
  - Adult events are detected from explicit terms in the title or categories only (fetish, BDSM, swinger, libertin, striptease, sex party, erotic, and so on). They get the category `adult`, `isAdult = true` and the tag `18+`.
  - A plain "18+" or K18 age limit only adds the tag `age:18+`. It does not age-gate the event.
- New connectors in `src/lib/aggregation/connectors/`. All of them are events only and never import people:
  - `opendatasoft.ts` (`opendatasoft-events`): a generic ODS Explore v2.1 connector configured by baseUrl, dataset, where, orderBy, timezone and a field mapping. The mapping supports date + time in the local timezone, geo objects, cancelled flags and free flags. Images are off by default. It ships with `OPENAGENDA_MAPPING` and presets `ods-nantes`, `ods-bordeaux` and `ods-toulouse`, each storing its own licence and attribution on the DataSource row.
  - `linked-events.ts`: Helsinki Linked Events, CC BY 4.0. It only stores `cc_by` images; `event_only` image URLs are never stored. It filters out series containers (`super_event_type=none`) and skips cancelled and postponed events. Espoo and Vantaa events resolve to their nearest city.
  - `barcelona-agenda.ts`: the Barcelona Agenda cultural JSON download (about 200 MB), CC BY 4.0. Images are off by default.
  - `datatourisme.ts`: a DATAtourisme JSON-LD flux, Etalab 2.0. It needs an API key and a flux id, and is seeded disabled.
  - `seatgeek.ts`: SeatGeek, which needs a client_id. It is seeded disabled with commercialUse UNVERIFIED and stores no images.
  - `opendatahub.ts`: Open Data Hub South Tyrol, CC0 records only. The licence is filtered both in the server-side rawfilter and in normalize, and images are kept only when the image itself is CC0.
- `osm-overpass.ts` gets a new opt-in `extraGroups` option with these groups:
  - ADULT: stripclub and swingerclub, with adultOnly set.
  - NIGHTLIFE: nightclub, dance, music_venue and concert_hall.
  - THEATRE: theatre and arts_centre.
  - CINEMA.
  - CONFERENCE: conference, exhibition and events venues.
  - COWORKING: including hackerspaces, which become STARTUP_HUB.
  - CAMPUS: university and college.
  - FESTIVAL_GROUNDS.

  The VenueCategory enum is unchanged, so the new kinds map to EVENT_SPACE or STARTUP_HUB with tags (theatre, cinema, campus, festival-grounds, hackerspace). Shops (shop=erotic) are deliberately excluded. Elements tagged `lgbtq=primary` get the tag `lgbtq`, and `min_age>=18` gets `age:18+`.
- `taxonomy.ts` additions (additive only): event categories `conference`, `college`, `lgbtq`, `theatre`, `film` and `adult`, plus `ADULT_EVENT_CATEGORIES`.
- `registry.ts`: registers the 6 connectors. Seed rows can now override licence, licenseUrl, attribution and commercialUse. New seeds, all disabled: ods-nantes, ods-bordeaux, ods-toulouse, linked-events-helsinki, barcelona-agenda, opendatahub-events, datatourisme, seatgeek and osm-overpass-extended.

## Files
- Created:
  - `src/lib/aggregation/classify.ts`
  - `src/lib/aggregation/connectors/{opendatasoft,linked-events,barcelona-agenda,datatourisme,seatgeek,opendatahub}.ts`
  - `tests/aggregation-free-sources.test.ts`
  - `tests/fixtures/aggregation-free/*.json` (handcrafted)
- Modified:
  - `src/lib/aggregation/connectors/osm-overpass.ts`
  - `src/lib/aggregation/registry.ts`
  - `src/lib/discovery/taxonomy.ts`

## Live imports (local DB, 2026-12-04)
| Source | Fetched | Created | Failed | Notes |
|---|---|---|---|---|
| linked-events-helsinki | 2000 + 4200 | 953 + 3223 | 0 | The second run used super_event_type=none. 4,176 Helsinki-area events in total. A re-run gave 23 updated (reclassified) and 4,140 unchanged. 1,757 have CC BY images; there are no event_only image URLs. |
| barcelona-agenda | 5493 | 5010 | 0 | The rest are past or cancelled (skipped). A re-run gave 2 updated and 5,008 unchanged. |
| ods-nantes | 2000 | 1999 | 0 | Capped at maxRecords 2000 (5,017 upcoming). A re-run gave 2 created and 1,997 unchanged. |
| opendatahub-events | 2000 | 1929 | 58 | Partial: 58 rural events are more than 50 km from any GeoNames city ("No city within 50 km"). |
| osm-overpass-extended (Berlin) | 0 | 0 | — | **FAILED**: overpass-api.de returned "502, at capacity". The kumi and private.coffee mirrors returned HTML errors (their DB is missing). I stopped after 5 single requests and did not retry further. |

## Tests
- `npx vitest run tests/aggregation-free-sources.test.ts tests/aggregation.test.ts`: 37/37 passed.
- `npx tsc --noEmit`: no errors in my files.
- `npx eslint` on my files: clean.

## Keys and actions for the owner
- DATAtourisme: create a free account on datatourisme.fr and a JSON-LD flux (events, single file). Store the API key on the `datatourisme` source and set `config.fluxId`.
- SeatGeek: get a client_id at seatgeek.com/account/develop and read https://seatgeek.com/api-terms (commercial use and caching), then store the key on `seatgeek`.

## Known gaps
- OSM Berlin needs a re-run when Overpass recovers: `npm run import:sources -- --run osm-overpass-extended`.
- The Bordeaux and Toulouse presets were verified live but not imported. Toulouse currently has only 1 upcoming row.
- CONNECTOR_GUIDE.md was not updated (it is not my file). The new connectors should be added to its table.
- The classifier is keyword-based. Many Helsinki events stay `other` because their keywords are Finnish YSO terms that are not covered.
