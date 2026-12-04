# Free Data Expansion (Task 1 + Task 2)

Researched 2026-12-04 via web search. This complements FREE_API_INVENTORY.md, DATA_LICENSE_MATRIX.md and DATA_SOURCE_REGISTER.md and does not repeat them. Connectors already built: GeoNames, OSM Overpass, Wikidata, Ticketmaster Discovery, generic iCal, Paris Que faire, NYC Parks.
"?" = not verified from a primary source in this pass. Before enabling any connector, read the linked terms and set `license_code` and `permission_confirmed` (CONNECTOR_GUIDE.md).

## 1. Open-data event feeds (city / national / regional)

| Source | Coverage | Cost / key | Licence | Commercial | Access | Notes |
|---|---|---|---|---|---|---|
| **Linked Events (Helsinki)** | Helsinki, Espoo, other Finnish cities run their own instances | Free, no key for read | CC BY 4.0 by default. Images flagged `event_only` may only be used to promote that event | Y | REST `https://api.hel.fi/linkedevents/v1/event/` (JSON, paging, bbox/time filters). Updated hourly | Attribute as "Linked Events Helsinki API". Best-structured city API found. Sources: https://dev.hel.fi/apis/linkedevents/ , https://hri.fi/data/en/dataset/linked-events-tapahtumarajapinta |
| **DATAtourisme (France)** | All of France: events (FMA), venues, POIs from tourist offices | Free account + API key | Licence Ouverte / Etalab 2.0 (attribution) | Y | API key on datatourisme.fr; daily flux exports (CSV events-only or full RDF/JSON-LD) | One Bercy page says the platform will close in 2027 (unconfirmed elsewhere). Use the flux export, not per-query API. https://www.data.gouv.fr/datasets/datatourisme-la-base-nationale-des-donnees-publiques-dinformation-touristique-en-open-data , https://www.economie.gouv.fr/entreprises/open-data-donnees-tourisme |
| **Open Data Hub South Tyrol** | South Tyrol (IT) events, accommodation, POIs | Free, no key for open data | Per dataset metadata (`LicenseInfo`); many records CC0; images vary | Y for CC0 records | `https://tourism.api.opendatahub.bz.it/v1/Event` | Filter on `LicenseInfo.ClosedData=false` and licence. https://tourism.api.opendatahub.bz.it/v1 , https://databrowser.opendatahub.bz.it |
| **Barcelona Agenda cultural / Agenda diària** | Barcelona | Free, no key (CKAN) | CC BY 4.0 | Y | CSV/JSON on opendata-ajuntament.barcelona.cat (datasets `agenda-cultural`, `agenda-diaria`, `agenda-activitats-esportives`) | https://opendata-ajuntament.barcelona.cat/data/en/dataset/agenda-cultural , https://datos.gob.es/en/catalogo/l01080193-listado-de-eventos-diarios-de-la-ciudad-de-barcelona |
| **Madrid datos.madrid.es "Actividades culturales y de ocio (100 próximos días)"** | Madrid | Free | Madrid open-data terms (attribution) ? | Y ? | JSON/CSV/XML | Verify dataset id and licence. |
| **ATDW (Australia)** | All of Australia: events, venues, attractions (state tourism bodies) | Distributor API key; 30-day trial; ongoing distributor pricing unclear ? | ATDW Distributor Licence Agreement (attribution, keep current, no redistribution) | C | Register as Distributor (atdw.com.au) | Strong AU coverage; check whether a free tier remains. https://support.atdw.com.au/en/articles/64809-developer-api-integration-guide , https://data.gov.au/data/dataset/927d00f3-e64c-4331-9bae-52b4f64d2fcb |
| City of Melbourne open data | Melbourne | Free | CC BY ? | Y | Socrata/Opendatasoft | Only historical events, event permits, and "Venues for event bookings". Venues only; no live event feed. https://data.gov.au/data/dataset/melbourne-venues-for-event-bookings |
| City of Sydney "What's On" | Sydney | ? | ? | ? | ? | No open API found. Ask for the iCal/RSS feed. |
| Toronto Open Data "Festivals & Events" | Toronto | Free | Open Government Licence – Toronto | Y | CKAN JSON | Not re-verified in this pass. Check that the feed is still updated. |
| NYC Open Data (more datasets) | NYC | Free (Socrata app token optional) | NYC ToU | Y | Socrata | Beyond Parks: "NYC Permitted Event Information" (tvpp-9vvx) is already noted. Also the NYC Parks events feed. |
| Chicago Data Portal | Chicago | Free | City of Chicago ToU | Y | Socrata | Park District events and special event permits ? Verify dataset ids. |
| DataSF | San Francisco | Free | PDDL / ODC ? | Y | Socrata | No live general events feed found. Venues come from licences/permits. |
| Berlin daten.berlin.de | Berlin | Free | Per dataset (CC BY / DL-DE) | Y | CKAN | "Veranstaltungen" datasets (Weihnachtsmärkte, Straßenfeste, Volks- und Straßenfeste) are seasonal, not a nightlife feed. |
| Vienna data.wien.gv.at | Vienna | Free | CC BY 4.0 (Vienna OGD default) | Y | OGD WFS / CKAN | No current general events dataset confirmed. https://www.wien.gv.at/en/content/open-government-data |
| Amsterdam data.amsterdam.nl | Amsterdam | Free | CC0 / CC BY per dataset | Y | REST | Event feed is unconfirmed. The I amsterdam "What's on" has no open API. |
| Singapore data.gov.sg | Singapore | Free | Singapore Open Data Licence | Y | API | No events dataset confirmed. Use the venue datasets (hawker centres, etc.) only. |
| Other Opendatasoft city portals (e.g. Bordeaux, Nantes, Toulouse, Montpellier, Rennes "agenda") | French cities | Free | Usually Licence Ouverte / ODbL | Y | Same Explore v2.1 API as Paris | **Cheap win**: generalise the Paris connector into an "Opendatasoft dataset" connector. Also **OpenAgenda** (openagenda.com) feeds many of these. Its API needs a free key, licence is per agenda (often CC BY) ? |

## 2. Venue / POI bulk sources (no events)

| Source | Cost | Licence | Commercial | Access | Notes |
|---|---|---|---|---|---|
| Overture Places | Free | CDLA-Permissive-2.0 / Apache-2.0 per record | Y | Monthly GeoParquet on S3/Azure, DuckDB bbox | Already in inventory. Pull next after OSM. |
| FSQ OS Places | Free (gated: Hugging Face contact-share or FSQ token + Iceberg catalog) | Apache 2.0 | Y | HF `foursquare/fsq-os-places` (current release dt=2026-01-12) | The public S3 bucket is legacy. Contact os-places@foursquare.com. https://huggingface.co/datasets/foursquare/fsq-os-places , https://foursquare.com/resources/blog/data/evolving-fsq-open-source-places/ |
| Google Places API (New) | Paid per call after monthly free usage caps; billing account required | Google Maps Platform ToS: **no caching** except place_id; must show on/with Google map | C | Cloud console | Not a bulk source. Avoid on $0. |
| Yelp Fusion | **No free tier since 2024**: 30-day trial then ~$229+/mo ? | Yelp API ToS (no caching > 24h ?) | C | Self-serve trial | Skip. https://techcrunch.com/2024/08/02/yelps-lack-of-transparency-around-api-charges-angers-developers |

## 3. Commercial event APIs with a free tier

| Source | Cost / limit | Licence / commercial | Coverage | Access | Verdict |
|---|---|---|---|---|---|
| **SeatGeek Platform** | Free client_id. ~1,000 req/h is third-party info, unverified | SeatGeek API/SDK Terms (updated 2025-03-17). Read them for commercial use, caching and attribution | US/CA strong; some UK/EU | Self-serve at seatgeek.com/account/develop | **Add next** after reading terms. https://seatgeek.com/api-terms , https://platform.seatgeek.com |
| **Skiddle API** | Free key | **Non-commercial only. Commercial needs written approval from dev@skiddle.com** | UK clubs, gigs, festivals (very strong for nightlife) | Apply at skiddle.com/api | Email for approval (draft in partner-outreach/skiddle.md). https://www.skiddle.com/api/ , https://github.com/Skiddle/web-api |
| JamBase Data | Free Developer tier: 1,000 calls/month, non-commercial, attribution | Paid B2B licence for commercial | US-centric concerts | data.jambase.com | Dev/prototyping only unless licensed. https://apis.io/plans/jambase/jambase-plans-pricing/ |
| Setlist.fm | Free key, non-commercial only | Commercial needs a licence | Past setlists (not upcoming events) | setlist.fm API settings | Low value (historical). https://www.setlist.fm/help/api-terms |
| PredictHQ | Free/trial plan limited to a few locations (per inventory) | PHQ terms; display to end users restricted ? | Global, rich | Self-serve trial | Not viable at scale. Startup/academic programme unconfirmed. |
| Bandsintown | Free app_id **only for artists / their teams** | Data Application Terms forbid general aggregation | Global concerts | Request form | Not available to us. https://help.artists.bandsintown.com/en/articles/3372745-can-i-have-access-to-the-api-and-an-app-id-if-i-m-not-an-artist , https://corp.bandsintown.com/data-applications-terms |
| Songkick | Partnership + licence fee | Commercial | Global concerts | Sales | Not free. https://data.jambase.com/compare/songkick |
| MusicBrainz events | Free, 1 req/s, UA required | Core data CC0; supplementary CC BY-NC-SA | Mostly historical concerts/festivals | Web service or dumps | Use for festival/venue enrichment only, not upcoming listings. |
| Eventful | Shut down (~2020) | — | — | — | Dead. |
| Meetup | Pro subscription required for API (500 points/60 s) | Pro terms | — | Pro OAuth | Organizer-held only. https://help.meetup.com/hc/en-us/articles/41467209211917 |
| Luma | API requires Luma Plus per calendar | — | — | — | Organizer-held only (unchanged). |
| Eventbrite | No public search API. Org-scoped OAuth only | — | — | — | Organizer OAuth. |

## 4. Crawling, schema.org and social
- **Publisher iCal/RSS feeds** (venues, universities, councils, clubs): the best long-tail source. Many WordPress sites expose `/?ical=1` (The Events Calendar) or `/events/feed/`. Store publisher consent per feed (generic iCal connector exists).
- **schema.org `Event` JSON-LD crawling**: facts (title, date, venue) are generally not copyrightable, but descriptions and images are. Site ToS often prohibit scraping, and the EU sui generis database right protects substantial extraction. Rules: obey robots.txt, crawl only sites without anti-scraping ToS **or with written permission**, store only facts plus a deep link, take no images or long descriptions, use a low rate and an identifiable UA, and honour takedowns. Prefer an opt-in "add your site" flow where the venue pastes its URL and we parse its JSON-LD with consent. Never crawl RA, DICE, Eventbrite, Meetup, Facebook or Fever (their ToS forbid it).
- **Facebook Events**: no public events API since 2018. The Graph API only exposes events of Pages you administer. Route: venues paste their own event link or connect their Page (owner token). Do not scrape.
- **Organizer self-submission + venue claim**: already planned. Add bulk CSV/iCal import, "claim this venue" (email-domain or phone verification), and a licence grant in the ToS.

## 5. Affiliate routes (Task 2 context)
Affiliate programmes give you a **deep-link/commission**, and sometimes a product feed. They rarely give a free data licence by themselves.

| Provider | Affiliate / partner route | Data included? | Evidence |
|---|---|---|---|
| Ticketmaster | Impact.com campaigns per country; "Distributed Commerce" partners; the Discovery **Feed** is for approved affiliates | Yes, a feed for approved affiliates. The public Discovery API already works | https://developer.ticketmaster.com/partners/distribution-partners/affiliate-sign-up , https://business.ticketmaster.co.uk/?p=58805 |
| Skiddle | Own affiliate programme (share of booking fee, 30-day cookie) | API with written commercial approval | https://www.skiddle.com/affiliates/index.php |
| Eventbrite | Organizer-referral CPA via FlexOffers/Admitad (Impact unconfirmed). Attendee-side feed not found | No | https://www.flexoffers.com/affiliate-programs/eventbrite-affiliate-program |
| DICE | Partner-only GraphQL API for **promoters** (MIO). No public affiliate programme found | No | https://apis.io/providers/dice-fm/ |
| Resident Advisor | No public API/affiliate. Bespoke deals only (SoundCloud, Spotify) | No | https://press.soundcloud.com/239353-resident-advisor-and-soundcloud-announce-strategic-partnership-to-expand-artist-and-fan-connection-digitally-and-physically |
| StubHub / Viagogo | Affiliate programme | Resale, low fit | https://stubhub.com/affiliates |
| Fever | Affiliate/partner programme existence not confirmed in this pass | ? | — |

## 6. Odds of email access (solo dev, $0, pre-launch)

| Provider | Odds | Why | Action |
|---|---|---|---|
| Skiddle | **Medium** | Free API exists; commercial use is explicitly "email dev@skiddle.com"; affiliate model aligns (we send buyers) | Email (draft ready) |
| SeatGeek | **High (no email needed)** | Self-serve client_id | Sign up, read terms |
| Ticketmaster affiliate (Impact) | **Medium-high (self-serve application)** | Standard affiliate approval needs a live site with traffic | Apply after launch |
| JamBase | Medium for non-commercial dev tier, low for free commercial | Paid B2B product | Email only if needed (draft ready) |
| PredictHQ | Low-medium | Sells to enterprises; may offer startup credits ? | Optional short ask, after launch |
| Eventbrite | Low | Search API deliberately removed; organizer OAuth is the sanctioned path | Don't email. Build organizer OAuth |
| Meetup | Very low | Pro-only by policy | Don't email |
| Luma | Low | Plus-only API per calendar | Don't email. Ask organizers for iCal |
| Bandsintown | Very low | Artist-only by policy | Don't email |
| Songkick | Very low | Licence fee | Don't email |
| Resident Advisor | Very low now | No public programme; bespoke deals with large partners | Revisit with traction |
| DICE | Very low now | Promoter-only API | Revisit with traction; meanwhile promoters can submit |
| Fever | Very low | No public data programme found | Don't email |
| Timeleft | Very low | Consumer dinners product, no API or programme | Don't email |

## Top 10 free sources to add next (priority)
1. **Generic Opendatasoft connector** (Paris → Bordeaux/Nantes/Toulouse/Rennes, etc.) + **OpenAgenda** (verify key and licence)
2. **Linked Events** (Helsinki/Espoo/Turku), CC BY 4.0, no key
3. **DATAtourisme** daily events flux (all of France), Etalab 2.0
4. **Barcelona Agenda cultural/diària**, CC BY 4.0
5. **SeatGeek Platform** (US/CA) after reading the terms
6. **Overture Places** bulk venues
7. **FSQ OS Places** bulk venues (Apache 2.0)
8. **Open Data Hub South Tyrol** events (CC0 records only)
9. **Madrid "Actividades culturales y de ocio"** + Toronto Festivals & Events (verify the licence of each)
10. **Venue-consented iCal / schema.org JSON-LD "add your site" import** + Skiddle (UK) once commercial approval arrives
