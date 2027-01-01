import { conferences } from "./connectors/conferences";
// Connector registry and the default DataSource rows (all disabled except geonames-cities, ADR-007).
import { db } from "@/lib/db";
import type { Connector } from "./types";
import { geonamesCities } from "./connectors/geonames";
import { osmOverpass } from "./connectors/osm-overpass";
import { wikidataCities } from "./connectors/wikidata";
import { ticketmaster } from "./connectors/ticketmaster";
import { icalFeed } from "./connectors/ical";
import { parisQueFaire } from "./connectors/paris-quefaire";
import { nycParksEvents } from "./connectors/nyc-parks";
import { ODS_PRESETS, opendatasoftEvents } from "./connectors/opendatasoft";
import { linkedEvents } from "./connectors/linked-events";
import { barcelonaAgenda } from "./connectors/barcelona-agenda";
import { datatourisme } from "./connectors/datatourisme";
import { seatgeek } from "./connectors/seatgeek";
import { openDataHubEvents } from "./connectors/opendatahub";
import { kulturdatenBerlin } from "./connectors/kulturdaten-berlin";
import { madridAgenda } from "./connectors/madrid-agenda";
import { lisbonAgenda } from "./connectors/lisbon-agenda";
import { serpapiGoogleEvents } from "./connectors/serpapi-google-events";
import { footballData } from "./connectors/football-data";
import { thesportsdb } from "./connectors/thesportsdb";
import { wikidataEvents, wikidataVenues, wikidataWorldEvents } from "./connectors/wikidata-places";
import { hongKongEvents, montrealEvents, taiwanEvents, torontoEvents } from "./connectors/world-agendas";
import { OPEN_FEED_PRESETS, openFeed } from "./connectors/open-feed";
import { seoulCulture, tokyoBigSight } from "./connectors/asia-agendas";

export const CONNECTORS: Record<string, Connector> = Object.fromEntries(
  [
    conferences, geonamesCities, osmOverpass, wikidataCities, ticketmaster, icalFeed, parisQueFaire, nycParksEvents,
    opendatasoftEvents, linkedEvents, barcelonaAgenda, datatourisme, seatgeek, openDataHubEvents,
    kulturdatenBerlin, madridAgenda, lisbonAgenda, serpapiGoogleEvents, footballData, thesportsdb,
    wikidataVenues, wikidataEvents, openFeed, hongKongEvents, taiwanEvents, torontoEvents, montrealEvents, wikidataWorldEvents,
    seoulCulture, tokyoBigSight,
  ].map((c) => [c.id, c]),
);
export const getConnector = (id: string) => CONNECTORS[id] ?? null;

export function connectorInfo(c: Connector) {
  return {
    id: c.id, name: c.name, entity: c.entity, description: c.description, defaultConfig: c.defaultConfig, license: c.license,
    licenseUrl: c.licenseUrl, attribution: c.attribution, commercialUse: c.commercialUse, needsApiKey: c.needsApiKey,
  };
}

/** Per-source licence override (connectors such as opendatasoft-events serve datasets with different licences). */
type LicenceOverride = { license: string; licenseUrl: string; attribution: string; commercialUse?: Connector["commercialUse"] };

/** Default registry rows. commercialUse/licence values follow docs/data-sources/DATA_LICENSE_MATRIX.md. */
export const SEED_SOURCES: { key: string; connector: string; enabled: boolean; syncIntervalMinutes: number; config?: Record<string, unknown>; name?: string; licence?: LicenceOverride }[] = [
  { key: conferences.id, connector: conferences.id, enabled: false, syncIntervalMinutes: 1440 },
  { key: "geonames-cities", connector: "geonames-cities", enabled: true, syncIntervalMinutes: 7 * 24 * 60 },
  { key: "wikidata-cities", connector: "wikidata-cities", enabled: false, syncIntervalMinutes: 30 * 24 * 60 },
  { key: "osm-overpass", connector: "osm-overpass", enabled: false, syncIntervalMinutes: 30 * 24 * 60 },
  { key: "ticketmaster", connector: "ticketmaster", enabled: false, syncIntervalMinutes: 6 * 60 },
  { key: "paris-quefaire", connector: "paris-quefaire", enabled: false, syncIntervalMinutes: 24 * 60 },
  { key: "nyc-parks-events", connector: "nyc-parks-events", enabled: false, syncIntervalMinutes: 7 * 24 * 60 },
  ...Object.entries(ODS_PRESETS).map(([key, p]) => ({
    key, connector: "opendatasoft-events", enabled: false, syncIntervalMinutes: 24 * 60, name: p.name, config: p.config as Record<string, unknown>,
    licence: { license: p.license, licenseUrl: p.licenseUrl, attribution: p.attribution, commercialUse: "ALLOWED" as const },
  })),
  { key: "linked-events-helsinki", connector: "linked-events", enabled: false, syncIntervalMinutes: 12 * 60 },
  { key: "barcelona-agenda", connector: "barcelona-agenda", enabled: false, syncIntervalMinutes: 24 * 60 },
  { key: "opendatahub-events", connector: "opendatahub-events", enabled: false, syncIntervalMinutes: 24 * 60 },
  { key: "kulturdaten-berlin", connector: "kulturdaten-berlin", enabled: false, syncIntervalMinutes: 24 * 60 },
  { key: "madrid-agenda", connector: "madrid-agenda", enabled: false, syncIntervalMinutes: 24 * 60 },
  { key: "lisbon-agenda", connector: "lisbon-agenda", enabled: false, syncIntervalMinutes: 24 * 60 },
  { key: "wikidata-world", connector: "wikidata-world", enabled: false, syncIntervalMinutes: 7 * 24 * 60 },
  { key: "hongkong-lcsd", connector: "hongkong-lcsd", enabled: false, syncIntervalMinutes: 24 * 60 },
  { key: "taiwan-culture", connector: "taiwan-culture", enabled: false, syncIntervalMinutes: 24 * 60 },
  { key: "toronto-festivals", connector: "toronto-festivals", enabled: false, syncIntervalMinutes: 7 * 24 * 60 },
  { key: "montreal-events", connector: "montreal-events", enabled: false, syncIntervalMinutes: 24 * 60 },
  { key: "tokyo-big-sight", connector: "tokyo-big-sight", enabled: false, syncIntervalMinutes: 7 * 24 * 60 },
  // Key-based: stay disabled until the owner stores a key (and, for DATAtourisme, a flux id).
  { key: "datatourisme", connector: "datatourisme", enabled: false, syncIntervalMinutes: 24 * 60 },
  { key: "seatgeek", connector: "seatgeek", enabled: false, syncIntervalMinutes: 12 * 60 },
  // Free key from data.seoul.go.kr (account needed): stays off until staff store it.
  { key: "seoul-culture", connector: "seoul-culture", enabled: false, syncIntervalMinutes: 24 * 60 },
  // SerpApi free plan: 250 searches/month; connector enforces maxSearches per run and a monthly cap (config._usage).
  { key: "serpapi-google-events", connector: "serpapi-google-events", enabled: false, syncIntervalMinutes: 7 * 24 * 60 },
  { key: "football-data", connector: "football-data", enabled: false, syncIntervalMinutes: 24 * 60 },
  // Free test key is for development/testing only (commercial use needs a paid plan): keep disabled in production.
  { key: "thesportsdb", connector: "thesportsdb", enabled: false, syncIntervalMinutes: 24 * 60 },
  // Free worldwide venues + events, one city per run (--param citySlug=<slug>). OSM is chunked into 4 km bbox tiles.
  {
    key: "osm-venues", connector: "osm-overpass", enabled: false, syncIntervalMinutes: 30 * 24 * 60, name: "OpenStreetMap venues: nightlife, food, culture, parks (tiled)",
    config: {
      citySlug: "berlin-de", radiusKm: 6, tileKm: 4, timeoutSeconds: 120,
      categories: ["BAR", "PUB", "NIGHTCLUB", "CAFE", "RESTAURANT", "MUSIC_VENUE", "CONCERT_HALL", "EVENT_SPACE"],
      extraGroups: ["THEATRE", "CINEMA", "PARKS", "MUSEUMS"],
    },
  },
  { key: "wikidata-venues", connector: "wikidata-venues", enabled: false, syncIntervalMinutes: 30 * 24 * 60 },
  { key: "wikidata-events", connector: "wikidata-events", enabled: false, syncIntervalMinutes: 7 * 24 * 60 },
  ...Object.entries(OPEN_FEED_PRESETS).map(([key, p]) => ({
    key, connector: "open-feed", enabled: false, syncIntervalMinutes: 7 * 24 * 60, name: p.name,
    config: { ...p.config, licenseUrl: p.licenseUrl, attribution: p.attribution } as Record<string, unknown>,
    licence: { license: p.config.license, licenseUrl: p.licenseUrl, attribution: p.attribution, commercialUse: "ALLOWED" as const },
  })),
  {
    key: "osm-overpass-extended", connector: "osm-overpass", enabled: false, syncIntervalMinutes: 30 * 24 * 60, name: "OpenStreetMap extended venues (one city per run)",
    config: { citySlug: "berlin-de", radiusKm: 5, categories: ["NIGHTCLUB"], extraGroups: ["NIGHTLIFE", "THEATRE", "CINEMA", "CONFERENCE", "COWORKING", "CAMPUS", "FESTIVAL_GROUNDS", "ADULT"], timeoutSeconds: 120 },
  },
];

export async function seedSources() {
  const out: { key: string; created: boolean }[] = [];
  for (const s of SEED_SOURCES) {
    const c = CONNECTORS[s.connector]!;
    const exists = await db.dataSource.findUnique({ where: { key: s.key }, select: { id: true } });
    if (!exists)
      await db.dataSource.create({
        data: {
          key: s.key, name: s.name ?? c.name, connector: c.id, entity: c.entity === "CITY" ? "GEO" : c.entity, enabled: s.enabled,
          config: (s.config ?? c.defaultConfig) as object, license: s.licence?.license ?? c.license, licenseUrl: s.licence?.licenseUrl ?? c.licenseUrl,
          attribution: s.licence?.attribution ?? c.attribution, commercialUse: s.licence?.commercialUse ?? c.commercialUse, syncIntervalMinutes: s.syncIntervalMinutes, nextSyncAt: s.enabled ? new Date() : null,
        },
      });
    out.push({ key: s.key, created: !exists });
  }
  return out;
}
