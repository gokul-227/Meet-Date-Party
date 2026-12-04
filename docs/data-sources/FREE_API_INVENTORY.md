# Free API / Dataset Inventory

Checked: 2026-12-04. Covers only sources usable at **zero cost**. "Free key" means self-serve registration with no payment. Do not use keys until the owner creates them and stores them in Infisical.

| Source | Cost | Key needed | Free limit (official) | Use mode | Data we get | Notes |
|---|---|---|---|---|---|---|
| OSM via Geofabrik extracts | £0 | No | Unmetered downloads (fair use) | Bulk import (osm2pgsql flex / imposm3) + daily `.osc.gz` diffs | Bars, pubs, nightclubs, restaurants, cafes, music venues, theatres, coworking, hotels, stripclubs (`amenity=stripclub`), event venues | Primary venue backbone |
| Overpass (public) | £0 | No | <10k q/day nominal; <100 q and <10 MB/day for regular automated use | Dev/debug only | Same as OSM | Self-host Overpass if needed |
| Overture Maps Places | £0 | No | Unmetered (S3 public bucket) | Monthly GeoParquet release, DuckDB bbox filter | POIs with category, confidence, websites, socials | CDLA-2.0 / Apache-2.0 per record |
| FSQ OS Places | £0 | Free token (gated) | Unverified | Bulk Parquet | 100M+ POIs | Apache 2.0 |
| Wikidata | £0 | No (UA header) | 60 s processing per 60 s; 60 s timeout | SPARQL batches + weekly dumps for bulk | Venue/festival/org enrichment, Q-IDs | CC0 |
| GeoNames dumps | £0 | No | Unmetered | Daily dumps | Cities ≥500 pop, alt names, timezones | CC BY 4.0 |
| GeoNames web service | £0 | Free username | 10,000 credits/day, 1,000/hour | Occasional lookup | Reverse geocode, timezone | Prefer dumps |
| Natural Earth | £0 | No | — | One-time download | Country/admin polygons | Public domain |
| Ticketmaster Discovery v2 | £0 | Free key | 5,000/day; 2–5 req/s (docs disagree, use 2) | Scheduled pull per city geoPoint | Concerts, sports, arts, family, festivals with venue + ticket URL | Must link back + branding |
| SeatGeek Platform | £0 | Free client_id | Unverified | Scheduled pull | US/CA events | Verify terms before enabling |
| GitHub API | £0 | Optional token | 60/h anon, 5,000/h token | Org metadata only | Tech community orgs | No individual profiling |
| PredictHQ free plan | £0 | Free account | 2–3 locations, small radius | Not useful at scale | Event intelligence | Not recommended |
| Paris Open Data (Que Faire à Paris) | £0 | No | Unverified (Opendatasoft default quotas) | Daily pull | Paris events | ODbL |
| NYC Open Data (Socrata) | £0 | Optional app token | Throttled without token (unverified numbers) | Daily pull | Parks events, permitted events | |
| daten.berlin.de | £0 | No | — | Per dataset | Markets, festivals (verify) | Check licence per dataset |
| Public iCal feeds | £0 | No | Per publisher | Hourly/daily pull with ETag | Venue/university/org events | Record publisher permission |
| Organizer & venue submissions | £0 | — | — | First-party | Everything incl. singles nights, speed dating, private parties | Highest-value long tail |

## Not free (alternatives listed)
| Source | Barrier | Alternative |
|---|---|---|
| Meetup | Meetup Pro + approval | Organizer submissions; organizer-held Pro OAuth |
| Luma | Luma Plus per calendar | Organizer-provided iCal / submissions |
| Eventbrite search | Removed 2019/2020 | Organizer OAuth connector |
| Bandsintown | Artist-only app_id | Ticketmaster + venue iCal |
| Songkick | Closed/paid (unverified) | Ticketmaster + Wikidata festivals |
| Resident Advisor / DICE / Shotgun | Partner-only | Club/promoter submissions; venue iCal; partner talks later |
| AllEvents | Commercial licence | Municipal feeds + submissions |
| Devpost | No public API found | Hackathon organiser submissions; MLH / university iCal |
