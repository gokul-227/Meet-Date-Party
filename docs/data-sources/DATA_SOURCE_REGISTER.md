# Data Source Register

Checked: 2026-12-04. Method: read-only review of official docs, terms pages and help centres via web search. No accounts were created and no keys were used.
"Unverified" means no official source confirmed the point. Verify these points before enabling a connector in production.
Every connector stays `permission_confirmed=false` until its row here says **Approved for use** (see AGGREGATION_REUSE_FROM_RAP.md).

Legend for Status: GO = usable now at zero cost; GO-KEY = free self-serve key; GATED = partner/approval/paid; NO = no lawful automated access found.

| # | Source | Category | Status | Access | Licence / terms summary | Official source |
|---|--------|----------|--------|--------|--------------------------|-----------------|
| 1 | OpenStreetMap (planet + Geofabrik extracts) | Places, venues | GO | Bulk PBF download, self-hosted import (osm2pgsql / imposm3) | ODbL 1.0; attribution "© OpenStreetMap contributors"; share-alike applies to derived *databases* (Produced Works such as maps or app screens are not share-alike) | https://www.openstreetmap.org/copyright , https://download.geofabrik.de |
| 2 | Overpass API (public instances) | Places, ad-hoc only | GO (dev only) | Anonymous HTTP | Official wiki: ~10,000 queries/day is the nominal ceiling (a 1 GB/day figure is unverified). For regular automated use, stay under 1/100 of that (<100 queries, <10 MB a day). Commercial or bulk use should run its own instance | https://wiki.openstreetmap.org/wiki/Overpass_API |
| 3 | Wikidata | Venues, festivals, orgs, cities | GO | SPARQL (WDQS), dumps, REST | CC0 for structured data. WDQS: 60 s query timeout and 60 s of processing per 60 s per client (UA+IP). A descriptive User-Agent is required. Backend migration planned 2026-27 | https://www.wikidata.org/wiki/Wikidata:Data_access , https://www.mediawiki.org/wiki/Wikidata_Query_Service/User_Manual |
| 4 | GeoNames | Cities, admin areas, gazetteer | GO | Daily dumps (free); web service needs a free username | CC BY 4.0 (dump licence unverified in this pass, long-standing). Web service free limit is 10,000 credits/day and 1,000/hour per username. Premium web services are paid | https://www.geonames.org/export/ , https://www.geonames.org/export/web-services.html |
| 5 | Natural Earth | Country/admin boundaries, base cartography | GO | Download | Public domain (per naturalearthdata.com terms, unverified this pass) | https://www.naturalearthdata.com/about/terms-of-use/ |
| 6 | Overture Maps – Places | Places (~60M+ POIs) | GO | GeoParquet on S3/Azure, no key | CDLA-Permissive-2.0. Foursquare-sourced records are Apache-2.0 per record (since Sept 2025 release). No OSM data, so no ODbL share-alike. Text attribution not required; "© Overture Maps Foundation" suggested | https://docs.overturemaps.org/guides/places , https://docs.overturemaps.org/attribution |
| 7 | Foursquare Open Source Places (FSQ OS Places) | Places (100M+) | GO-KEY | Gated download (register, token, Iceberg catalog / Hugging Face gate) | Apache 2.0, commercial use allowed. Attribution and licence copy required | https://docs.foursquare.com/data-products/docs/fsq-places-open-source |
| 8 | Ticketmaster Discovery API v2 | Concerts, sports, arts, festivals | GO-KEY | Free self-serve key | Default 5,000 calls/day. Getting Started says 5 req/s, the FAQ says 2 req/s (use 2). Higher quota requires a ToS/branding compliance review. Terms allow throttling of calls "not primarily in response to direct user actions". Caching and redistribution limits: unverified, must link back to Ticketmaster purchase URL (branding guide) | https://developer.ticketmaster.com/products-and-docs/apis/getting-started/ , https://developer.ticketmaster.com/support/terms-of-use/ |
| 9 | SeatGeek Platform API | US/CA events | GO-KEY | Free client_id registration | Rate limits and commercial/caching terms unverified | https://platform.seatgeek.com |
| 10 | PredictHQ | Global event intelligence | GATED (tiny free) | Free plan after 14-day trial | Free plan is limited to 2–3 locations with a 2–5 mile radius (official pages disagree). Display/redistribution in a consumer app is not permitted on free terms (unverified, assume no) | https://www.predicthq.com/pricing |
| 11 | Bandsintown | Concerts | GATED | app_id by request only | API limited to artists and those acting for them. Other uses need written consent. "Do not share nor modify content, do not scrape" | https://corp.bandsintown.com/data-applications-terms , https://help.artists.bandsintown.com/en/articles/3372745 |
| 12 | Songkick | Concerts | GATED/NO | Keys issued manually. Reports say new general-developer keys are closed or paid (~$500/mo reported, unverified) | Commercial licence required | https://www.songkick.com/developer (unverified current state) |
| 13 | Eventbrite API v3 | Events | GATED | Free OAuth key, but **public event search was shut down Dec 2019 / Feb 2020** | Can only read events of organisations you are authorised for (organizer integration) | https://www.eventbrite.com/platform/docs/changelog |
| 14 | AllEvents | Events | GATED | Commercial licensing via sales; no public pricing found | Unverified | https://allevents.in (unverified) |
| 15 | Resident Advisor | Electronic music / clubs | GATED | Partner-only API (e.g. SoundCloud partnership). No public developer programme found | Scraping not acceptable | https://ra.co (unverified) |
| 16 | DICE | Gigs, club nights | GATED | Partner-only GraphQL (MIO partner platform tokens), organizer-scoped | Organizer-authorised data only | https://dice.fm (partner docs unverified) |
| 17 | Shotgun | Club events (FR/EU) | GATED | No public API docs found. Organizer-side integrations only (unverified) | Unverified | https://shotgun.live |
| 18 | Meetup GraphQL API | Community / tech / social | GATED | OAuth consumers can only be created by members with an active **Meetup Pro** subscription, and approval is discretionary. Access is revoked if Pro lapses | Meetup API licence terms | https://www.meetup.com/graphql/guide/ , https://help.meetup.com/hc/en-us/articles/41467209211917 |
| 19 | Luma (lu.ma) API | Tech / startup events | GATED | Requires **Luma Plus** on the specific calendar. Key scoped to one calendar | Only calendars you own or are admin of. Public calendars' iCal export possible where the organiser exposes it (verify) | https://help.luma.com/p/luma-api , https://docs.luma.com |
| 20 | Devpost | Hackathons | NO official API | No documented public API found (unverified). Use organiser submissions or hackathon-owner iCal | — | https://devpost.com |
| 21 | GitHub REST/GraphQL | Org metadata (communities, OSS orgs) | GO-KEY | 60 req/h unauthenticated, 5,000/h with token | GitHub ToS / API terms. Public data, no user profiling of individuals (spec rule: no private social profiles) | https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api |
| 22 | Public iCalendar feeds (RFC 5545) | Venues, universities, orgs | GO (per feed) | HTTP GET .ics | Licence is per publisher. Import only with publisher consent or explicit open licence. Record it per feed | RFC 5545 |
| 23 | Paris – Que Faire à Paris ? | Paris events | GO | opendata.paris.fr (Opendatasoft API, no key) | ODbL (Paris Open Data portal) | https://www.data.gouv.fr/datasets/que-faire-a-paris-evenements-et-activites |
| 24 | NYC Open Data – NYC Parks Events Listing (fudw-fgrp), Permitted Event Information (tvpp-9vvx) | NYC events | GO | Socrata SODA API (app token optional) | NYC Open Data terms of use (free reuse; licence wording unverified) | https://catalog.data.gov/dataset/nyc-parks-events-listing-event-listing , https://catalog.data.gov/dataset/nyc-permitted-event-information |
| 25 | Berlin – daten.berlin.de | Berlin events/markets | GO (per dataset) | CKAN portal | Portal uses CC0 / CC BY / DL-DE 2.0 per dataset. Specific events dataset licence: unverified. Open Data Ordinance lists Veranstaltungen (markets, street festivals, concerts) as a covered category | https://daten.berlin.de , https://www.berlin.de/moderne-verwaltung/e-government/open-data-1513722.php |
| 26 | London Datastore | London | Unverified | CKAN | OGL v3 typical. No dedicated events feed confirmed | https://data.london.gov.uk |
| 27 | data.gouv.fr / DATAtourisme (France) | France events & POIs | GO (unverified) | API / dumps | DATAtourisme publishes under Licence Ouverte (Etalab), unverified this pass | https://www.datatourisme.fr |
| 28 | Organizer / venue submissions | All | GO | First-party forms + organizer OAuth (Eventbrite, Luma, DICE where authorised) | Our own terms. Organizer grants licence on submission | — |
| 29 | Hong Kong LCSD programmes (data.gov.hk) | Hong Kong culture | GO (checked 2027-01-01) | XML, daily, no key | DATA.GOV.HK Terms of Use: free commercial reuse with source and ownership named. English texts | https://data.gov.hk/en/terms-and-conditions |
| 30 | Taiwan Ministry of Culture events (data.gov.tw) | Taiwan culture | GO (checked 2027-01-01) | JSON, daily, no key | Open Government Data License v1.0: commercial reuse with attribution. Contact persons' e-mails and phones are removed on import | https://data.gov.tw/dataset/6012 |
| 31 | City of Toronto festivals & events | Toronto | GO (checked 2027-01-01) | JSON (270 MB, streamed), weekly, no key | Open Government Licence – Toronto: commercial reuse with attribution | https://open.toronto.ca/dataset/festivals-events/ |
| 32 | Ville de Montréal événements publics | Montréal | GO (checked 2027-01-01) | CSV, daily, no key | CC BY 4.0. Dates without times | https://donnees.montreal.ca/dataset/evenements-publics |
| 33 | Brisbane City Council events | Brisbane | GO (checked 2027-01-01) | Opendatasoft API, no key | CC BY 4.0 | https://data.brisbane.qld.gov.au/explore/dataset/brisbane-city-council-events/ |
| 35 | Wikidata, dated events worldwide | Festivals, concerts, conferences, championships | GO (checked 2027-01-01) | SPARQL, 2 queries a week, no key | CC0. Seasons, tours, parts of events and year-only dates are left out | https://www.wikidata.org/wiki/Wikidata:Licensing |
| 34 | OpenAgenda public export, all other places | France, Switzerland, Belgium | GO | Opendatasoft API, no key | Licence Ouverte v1.0; same dataset as the city sources | https://public.opendatasoft.com/explore/dataset/evenements-publics-openagenda/ |
| 36 | Comune di Bologna, Bologna Agenda Cultura | Bologna culture | GO (checked 2027-01-01) | Opendatasoft API, daily, no key | CC BY 4.0 (dataset page). Online events and other towns of the metropolitan area are left out. Listed show days become one event each | https://opendata.comune.bologna.it/explore/dataset/eventi-bologna-agenda-cultura/ |
| 37 | Junta de Castilla y León, agenda cultural | Valladolid, Burgos, León, Salamanca and the rest of the region | GO (checked 2027-01-01) | Opendatasoft API, daily, no key | CC BY 4.0 (dataset page). Placed by coordinates. Images not stored | https://analisis.datosabiertos.jcyl.es/explore/dataset/eventos-de-la-agenda-cultural-categorizados-y-geolocalizados/ |
| 38 | Stadt Neuss, Veranstaltungskalender | Neuss (Düsseldorf area) | GO (checked 2027-01-01) | Opendatasoft API, daily, no key | CC BY 4.0 (dataset page). Times are published in UTC | https://opendata.rhein-kreis-neuss.de/explore/dataset/stadt-neuss-veranstaltungskalender/ |
| 39 | Stad Gent, toeristische evenementen | Ghent | GO (checked 2027-01-01) | Opendatasoft API, daily, no key | Modellicentie Gratis Hergebruik v1.0: any lawful use including commercial, credit the licensor. Standing markets listed for decades are left out | https://data.stad.gent/explore/dataset/toeristische-evenementen-visit-gent/ |
| 40 | Seoul cultural events (서울시 문화행사 정보, OA-15486) | Seoul culture | GO-KEY (checked 2027-01-01) | JSON API, daily, free key from data.seoul.go.kr | KOGL Type 1 (공공누리 제1유형): credit the source; commercial use and changes allowed; no third-party rights listed. Phone numbers and images not stored | https://data.seoul.go.kr/dataList/OA-15486/S/1/datasetView.do |
| 41 | Tokyo Big Sight event schedule | Tokyo trade fairs and public shows | GO (checked 2027-01-01) | CSV (Shift_JIS), weekly, no key | CC BY 4.0 (Tokyo Metropolitan Government open data catalogue). Contact names and phones not stored | https://catalog.data.metro.tokyo.lg.jp/dataset/t001001d0000000001 |
| 42 | mastodon.social hashtag timelines ("From around the web") | Posts about going out | GO (checked 2027-01-01) | Mastodon API, no key, every 2 h per hashtag | Terms effective 2026-08-31: public content may be read by "RSS aggregators and readers" and embedded; authors' discoverable/indexable/noindex choices honoured. Title, excerpt, author name, link only; no images. See docs/ops/WEB_POSTS.md | https://mastodon.social/terms |
| 43 | Global Voices, arts and culture feed ("From around the web") | Posts about culture | GO (checked 2027-01-01) | RSS, no key, every 6 h | CC BY 3.0, commercial use allowed; link the story, name the author, link the licence, say it was shortened. Photos not covered, none shown | https://globalvoices.org/about/global-voices-attribution-policy/ |
| 44 | Lemmy communities on lemmy.world ("From around the web") | Posts about concerts | ACTIVE (owner, 2027-01-02) | Lemmy API, no key | Terms allow any provided method "in good faith"; no licence stated for members' posts, so title, short excerpt and link only | https://legal.lemmy.world/tos/ |
| 45 | The Conversation arts feeds ("From around the web") | Articles about culture | ACTIVE (owner, 2027-01-02) | Atom, no key | CC BY-ND 4.0, extracts with a link allowed, ads allowed; but credit the author's institution, no systematic republishing, use their page counter: we show title, extract, link, all authors with institutions | https://theconversation.com/republishing-guidelines |
| 46 | mastodon.online hashtag timelines ("From around the web") | Posts about going out | GO (checked 2027-01-02) | Mastodon API, no key, every 4 h per hashtag, 8 hashtags | Same operator as no. 42 (Mastodon GmbH). Terms effective 2026-08-31 (read via /api/v1/instance/terms_of_service): "Anyone, or any computer, might access your Content via RSS aggregators and readers, embed your Content in web pages and other media, or index and store your Content". Hashtag feeds public in instance settings. New terms announced for 2027-01-22: read again. Title, excerpt, author name, link only; no images; authors' opt-outs honoured as for no. 42 | https://mastodon.online/terms |
| 47 | Bluesky public API | Posts about going out | OWNER DECISION (checked 2027-01-02) | AppView public.api.bsky.app | Hashtag search (app.bsky.feed.searchPosts) answers 403 without an account. Terms (updated 2025-08-14) license content only to Bluesky; developer guidelines (docs repository archived 2026-08-18) set report, block and delete duties but say nothing on commercial display or credit. Not added; see OWNER-DECISIONS | https://bsky.social/about/support/tos |

## Per-provider detail (spec 6.2 fields)

Fields: API · Registration · Free quota · Paid · Commercial use · Attribution · Caching · Redistribution · Coverage · Freshness · Restrictions · Approval.

### OpenStreetMap
API: no bulk API, so use planet/extract files. Registration: none. Free quota: Geofabrik extracts are free (be polite, no hammering, and use `.osc` diffs for updates). Paid: none. Commercial: yes. Attribution: "© OpenStreetMap contributors" with a link to the copyright page. Caching: yes. Redistribution: yes under ODbL, but a derived database we publish (for example an exported venue list) must stay ODbL. Keep OSM-derived rows identifiable (`source=osm`) so we never merge them into a proprietary-licensed table that we then redistribute. Coverage: global. Freshness: minutely diffs (planet), daily Geofabrik. Restrictions: the public tile and Nominatim servers have strict usage policies, so self-host. Approval: none.

### Overpass
For dev exploration only. Production imports use Geofabrik plus osm2pgsql (flex output). Spec 6.3 explicitly forbids massive Overpass production use.

### Wikidata
CC0, with no attribution required (courtesy credit recommended). Use for venue/festival enrichment (Q-IDs, official website, capacity, social links). Respect the WDQS 60 s budget. Use dumps for bulk loads.

### GeoNames
Use `cities500.zip` / `allCountries.zip` / `alternateNamesV2.zip` daily dumps for the city gazetteer and multilingual names. CC BY 4.0, so credit "GeoNames" with a link. The web service (10k credits/day) is only for occasional lookups.

### Natural Earth
Public domain. Country/admin-1 polygons for coarse region filters and map backdrop.

### Overture Places / FSQ OS Places
The best zero-cost complement to OSM for restaurants, bars and cafes, with no share-alike. Track the per-record licence (`CDLA-2.0` vs `Apache-2.0`). For Apache records, ship the licence text plus a notice of modification (Overture 2025-09 release notes).

### Ticketmaster Discovery
5,000/day is about 200 calls/hour. Enough for 30 cities by `geoPoint`/`dmaId` with page size 200, refreshing about every 6 h. Must link to Ticketmaster's event URL and follow the branding guide. Caching and storage duration are not stated in the sources found (unverified), so store minimal fields, refresh, and expire events after their end date. The Discovery Feed (bulk) is available for higher volume after approval. Coverage is strongest in US/CA/UK/IE/AU/NZ/MX and parts of EU (unverified per country).

### Eventbrite
Public search is gone. Use it only as an organizer-authorised connector (an organizer connects their account; we pull their org's events).

### Meetup / Luma / DICE / Shotgun
All are organizer-scoped and paid or partner-gated. Strategy: "Connect your Meetup/Luma calendar" for organizers who already hold Pro/Plus. Never scrape.

### Bandsintown / Songkick / RA / AllEvents
Not available to us at zero budget for aggregation. Alternatives: Ticketmaster, organizer submissions, venue iCal, and Wikidata festival entities.

### Municipal feeds
Paris (ODbL), NYC (Socrata), and Berlin (CKAN, check per-dataset licence) are confirmed to exist. The licence of each dataset must be recorded in `source.license` before enabling it.
