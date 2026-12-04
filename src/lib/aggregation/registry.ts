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

export const CONNECTORS: Record<string, Connector> = Object.fromEntries(
  [geonamesCities, osmOverpass, wikidataCities, ticketmaster, icalFeed, parisQueFaire, nycParksEvents].map((c) => [c.id, c]),
);
export const getConnector = (id: string) => CONNECTORS[id] ?? null;

export function connectorInfo(c: Connector) {
  return {
    id: c.id, name: c.name, entity: c.entity, description: c.description, defaultConfig: c.defaultConfig, license: c.license,
    licenseUrl: c.licenseUrl, attribution: c.attribution, commercialUse: c.commercialUse, needsApiKey: c.needsApiKey,
  };
}

/** Default registry rows. commercialUse/licence values follow docs/data-sources/DATA_LICENSE_MATRIX.md. */
export const SEED_SOURCES: { key: string; connector: string; enabled: boolean; syncIntervalMinutes: number; config?: Record<string, unknown>; name?: string }[] = [
  { key: "geonames-cities", connector: "geonames-cities", enabled: true, syncIntervalMinutes: 7 * 24 * 60 },
  { key: "wikidata-cities", connector: "wikidata-cities", enabled: false, syncIntervalMinutes: 30 * 24 * 60 },
  { key: "osm-overpass", connector: "osm-overpass", enabled: false, syncIntervalMinutes: 30 * 24 * 60 },
  { key: "ticketmaster", connector: "ticketmaster", enabled: false, syncIntervalMinutes: 6 * 60 },
  { key: "paris-quefaire", connector: "paris-quefaire", enabled: false, syncIntervalMinutes: 24 * 60 },
  { key: "nyc-parks-events", connector: "nyc-parks-events", enabled: false, syncIntervalMinutes: 7 * 24 * 60 },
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
          config: (s.config ?? c.defaultConfig) as object, license: c.license, licenseUrl: c.licenseUrl, attribution: c.attribution,
          commercialUse: c.commercialUse, syncIntervalMinutes: s.syncIntervalMinutes, nextSyncAt: s.enabled ? new Date() : null,
        },
      });
    out.push({ key: s.key, created: !exists });
  }
  return out;
}
