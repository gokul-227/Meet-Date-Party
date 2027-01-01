# Data Licence Matrix

Checked 2026-12-04. Y = permitted, N = not permitted, C = conditional, ? = unverified. "Store" means persisting in our DB. "Redistribute" means exposing the dataset or bulk export to third parties. Showing individual records in our app UI is "Display".

| Source | Licence | Commercial | Attribution required | Store/cache | Display in app | Redistribute bulk | Share-alike | Approval |
|---|---|---|---|---|---|---|---|---|
| OpenStreetMap | ODbL 1.0 | Y | Y "© OpenStreetMap contributors" | Y | Y | C (ODbL, keep open) | Y (database) | N |
| Overture Places | CDLA-Permissive-2.0 / Apache-2.0 per record | Y | Suggested / Y for Apache (licence + change notice) | Y | Y | Y | N | N |
| FSQ OS Places | Apache 2.0 | Y | Y | Y | Y | Y | N | Registration |
| Wikidata | CC0 | Y | N (courtesy) | Y | Y | Y | N | N |
| GeoNames | CC BY 4.0 | Y | Y | Y | Y | Y with credit | N | N |
| Natural Earth | Public domain | Y | N | Y | Y | Y | N | N |
| Ticketmaster Discovery | TM API Terms | C (?) | Y (branding, link to TM) | C ? (refresh, no stale data) | Y with link | N ? | — | Key; review to raise quota |
| SeatGeek | SeatGeek API terms | ? | ? | ? | ? | ? | — | Key |
| PredictHQ free | PHQ terms | ? | ? | ? | N ? | N | — | Account |
| Eventbrite (org-scoped) | Eventbrite API terms | C | ? | C | C | N | — | Organizer OAuth |
| Meetup | Meetup API licence | C (Pro) | ? | ? | ? | N | — | Pro + approval |
| Luma | Luma terms | C (Plus) | ? | ? | ? | N | — | Plus per calendar |
| Bandsintown | Data Application Terms | N for us | Y | ? | N | N ("do not share") | — | Written consent |
| Songkick | Commercial | ? | ? | ? | ? | N | — | Yes |
| RA / DICE / Shotgun | Partner agreements | ? | ? | ? | ? | N | — | Partnership |
| AllEvents | Commercial licence | ? | ? | ? | ? | ? | — | Yes |
| Devpost | No API | N (no scraping) | — | — | — | — | — | — |
| GitHub | GitHub ToS | C | — | C | C | N | — | Token optional |
| Paris Open Data | ODbL | Y | Y | Y | Y | C (ODbL) | Y | N |
| NYC Open Data | NYC Open Data ToU | Y ? | ? | Y | Y | ? | ? | N |
| Berlin open data | CC0 / CC BY / DL-DE 2.0 per dataset | Y | Per dataset | Y | Y | Y | N | N |
| Bologna, Castilla y León, Neuss agendas | CC BY 4.0 | Y | Y (credit line on the source) | Y | Y | Y with credit | N | N |
| Stad Gent | Modellicentie Gratis Hergebruik v1.0 | Y | Y (name the licensor) | Y | Y | Y | N | N |
| Seoul Open Data Plaza (OA-15486) | KOGL Type 1 | Y | Y | Y | Y | Y with credit | N | Free key |
| Tokyo open data (Tokyo Big Sight) | CC BY 4.0 | Y | Y | Y | Y | Y with credit | N | N |
| London Datastore | OGL v3 typical (?) | Y | Y | Y | Y | Y | N | N |
| Public iCal | Per publisher | ? | Per publisher | C | C | N | — | Publisher consent |
| Organizer/venue/user submissions | Our ToS (licence grant) | Y | — | Y | Y | Per ToS | — | N |

## Engineering rules derived from the matrix
1. Every record carries `source_id`, `source_record_id`, `license_code`, `attribution_text`, `fetched_at`, `expires_at`.
2. Records with `share_alike=true` (OSM, Paris ODbL) are never written into a dataset we redistribute under other terms. App display is fine. ODbL "Produced Work" rules need an attribution footer on map and venue pages.
3. Ticketmaster records always render the TM purchase link and get refreshed or expired. Never show past or stale prices.
4. The connector refuses to run unless `license_code` is set and `permission_confirmed=true` (RAP pattern).
5. Never mark a record as "imported" unless it came from a real fetch (spec: no invented data).
