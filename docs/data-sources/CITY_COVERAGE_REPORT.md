# City Coverage Report (30 launch cities)

Checked 2026-12-04. Coverage is **plausible** coverage based on provider-declared markets, not measured counts. Measure real counts after the first import, and never display these estimates as imported data.

Universal sources (all 30 cities): OSM, Overture Places, FSQ OS Places, Wikidata, GeoNames, Natural Earth, organizer/venue/user submissions.
TM = Ticketmaster Discovery (markets unverified per country). SG = SeatGeek (US/CA focus, unverified). Muni = municipal open data.

## Architecture (city-agnostic)
- Cities are rows in a `city` table seeded from GeoNames (`cities15000`) and are never hard-coded. Each row holds `geonames_id`, `wikidata_qid`, `osm_relation_id` (resolved at import), `bbox`, `timezone` and `enabled`.
- OSM import region = the Geofabrik extract containing the city. Clip it with `osmium extract --bbox` (or `--polygon` from the OSM admin relation), then load it with osm2pgsql flex.
- Resolve the OSM relation at import time. Use Wikidata `P402` (OSM relation ID) on the city QID, which is more robust than hand-maintaining IDs here. The relation IDs below are intentionally not listed because none was verified in this pass.
- Event connectors query by `lat,lon,radius` derived from the bbox, so adding a city means adding one row.

## Table
Bbox = approximate (W, S, E, N) in WGS84, covering the metro core. Widen it if suburbs are needed.

| City | Country | Approx bbox (W,S,E,N) | Geofabrik extract | Event sources (plausible) | Muni feed |
|---|---|---|---|---|---|
| Berlin | DE | 13.08,52.33,13.77,52.68 | europe/germany/berlin | TM, iCal, Muni | daten.berlin.de (licence per dataset) |
| London | GB | -0.51,51.28,0.33,51.70 | europe/united-kingdom/england/greater-london | TM, iCal | London Datastore (events feed unverified) |
| New York | US | -74.26,40.49,-73.70,40.92 | north-america/us/new-york | TM, SG, iCal, Muni | NYC Open Data: Parks Events (fudw-fgrp), Permitted Events (tvpp-9vvx) |
| Los Angeles | US | -118.67,33.70,-118.15,34.34 | north-america/us/california/socal | TM, SG, iCal | data.lacity.org (events feed unverified) |
| San Francisco | US | -122.52,37.70,-122.35,37.83 | north-america/us/california/norcal | TM, SG, iCal | DataSF (events feed unverified) |
| Amsterdam | NL | 4.73,52.28,5.07,52.43 | europe/netherlands/noord-holland | TM, iCal | data.amsterdam.nl (unverified) |
| Paris | FR | 2.22,48.81,2.47,48.91 | europe/france/ile-de-france | TM (FR, unverified), iCal, Muni | Que Faire à Paris (ODbL) |
| Barcelona | ES | 2.05,41.32,2.23,41.47 | europe/spain/cataluna | TM, iCal | opendata-ajuntament.barcelona.cat (agenda, unverified) |
| Madrid | ES | -3.84,40.31,-3.52,40.56 | europe/spain/madrid | TM, iCal | datos.madrid.es (agenda, unverified) |
| Lisbon | PT | -9.23,38.69,-9.09,38.80 | europe/portugal | iCal (TM PT unverified) | dados.cm-lisboa.pt (unverified) |
| Dubai | AE | 55.05,24.90,55.60,25.36 | asia/gcc-states | iCal, submissions (TM unverified) | Dubai Pulse (unverified) |
| Singapore | SG | 103.60,1.20,104.05,1.48 | asia/malaysia-singapore-brunei | TM SG (unverified), iCal | data.gov.sg (unverified) |
| Tokyo | JP | 139.56,35.52,139.92,35.82 | asia/japan/kanto | iCal, submissions | Tokyo open data (unverified) |
| Bangkok | TH | 100.33,13.49,100.94,13.96 | asia/thailand | iCal, submissions | — |
| Sydney | AU | 150.90,-34.10,151.35,-33.70 | australia-oceania/australia | TM AU, iCal | City of Sydney open data (unverified) |
| Melbourne | AU | 144.80,-37.95,145.10,-37.70 | australia-oceania/australia | TM AU, iCal | data.melbourne.vic.gov.au (events, unverified) |
| Toronto | CA | -79.64,43.58,-79.12,43.86 | north-america/canada/ontario | TM, SG, iCal | Toronto Open Data "Festivals & Events" (unverified) |
| Chicago | US | -87.94,41.64,-87.52,42.02 | north-america/us/illinois | TM, SG, iCal | data.cityofchicago.org (permits/events, unverified) |
| Miami | US | -80.32,25.70,-80.12,25.86 | north-america/us/florida | TM, SG, iCal | — |
| Prague | CZ | 14.22,49.94,14.71,50.18 | europe/czech-republic | TM CZ (unverified), iCal | opendata.praha.eu (unverified) |
| Vienna | AT | 16.18,48.12,16.58,48.33 | europe/austria | TM AT, iCal | data.gv.at Wien (events, unverified) |
| Zurich | CH | 8.45,47.32,8.63,47.43 | europe/switzerland | TM CH (unverified), iCal | data.stadt-zuerich.ch (unverified) |
| Seoul | KR | 126.76,37.43,127.18,37.70 | asia/south-korea | iCal, submissions | data.seoul.go.kr cultural events (unverified) |
| Hong Kong | HK | 113.83,22.15,114.43,22.56 | asia/china (HK subset) | iCal, submissions | data.gov.hk (LCSD events, unverified) |
| Mumbai | IN | 72.77,18.89,72.99,19.27 | asia/india/western-zone | iCal, submissions | — |
| Delhi | IN | 76.84,28.40,77.35,28.88 | asia/india/northern-zone | iCal, submissions | — |
| Bengaluru | IN | 77.46,12.83,77.78,13.14 | asia/india/southern-zone | iCal, submissions | — |
| São Paulo | BR | -46.83,-23.78,-46.36,-23.36 | south-america/brazil/sudeste | iCal, submissions | dados.prefeitura.sp.gov.br (unverified) |
| Mexico City | MX | -99.36,19.18,-98.94,19.59 | north-america/mexico | TM MX, iCal | datos.cdmx.gob.mx (unverified) |
| Cape Town | ZA | 18.30,-34.36,18.95,-33.70 | africa/south-africa | iCal, submissions | odp.capetown.gov.za (unverified) |

Geofabrik paths follow the download.geofabrik.de layout (for example `europe/germany/berlin-latest.osm.pbf`). Confirm exact sub-region names when scripting, since some (e.g. India zones, `asia/gcc-states`) are unverified.

## Gaps
Asia (Tokyo, Seoul, Bangkok, Indian cities, Hong Kong) and Cape Town/São Paulo have weak zero-budget event coverage. Venues come from OSM/Overture, but events there depend on organizer submissions, venue iCal and later partnerships. This is the main reason to build the organizer submission flow early.
