// Connector contract for the aggregation engine (ADR-007). A connector only fetches raw pages and maps them
// onto normalized records; dedupe, persistence, metrics and scheduling live in ./pipeline.ts.
import { z } from "zod";
import { EVENT_CATEGORY_SLUGS } from "@/lib/discovery/taxonomy";

export type EntityKind = "VENUE" | "EVENT" | "CITY";

export const VENUE_CATEGORY_VALUES = [
  "RESTAURANT", "BAR", "PUB", "NIGHTCLUB", "LOUNGE", "ROOFTOP_BAR", "BEACH_CLUB", "STRIP_CLUB", "ADULT_VENUE",
  "MUSIC_VENUE", "CONCERT_HALL", "CAFE", "COWORKING", "STARTUP_HUB", "HOTEL", "EVENT_SPACE", "OTHER",
] as const;
export type VenueCategoryValue = (typeof VENUE_CATEGORY_VALUES)[number];

const lat = z.number().min(-90).max(90);
const lng = z.number().min(-180).max(180);
const str = (max: number) => z.string().max(max);

export const normalizedVenueSchema = z.object({
  kind: z.literal("VENUE"),
  externalId: str(200).min(1),
  name: str(200).min(1),
  category: z.enum(VENUE_CATEGORY_VALUES),
  tags: z.array(str(60)).max(30),
  description: str(4000),
  address: str(400),
  lat,
  lng,
  website: str(2000),
  phone: str(80),
  openingHours: str(1000),
  adultOnly: z.boolean(),
  citySlug: str(120).optional(),
  externalUrl: str(2000).optional(),
});
export type NormalizedVenue = z.infer<typeof normalizedVenueSchema>;

export const normalizedEventSchema = z.object({
  kind: z.literal("EVENT"),
  externalId: str(200).min(1),
  title: str(300).min(1),
  description: str(8000),
  category: z.enum(EVENT_CATEGORY_SLUGS),
  genres: z.array(str(40)).max(20),
  tags: z.array(str(60)).max(30),
  startsAt: z.date(),
  endsAt: z.date().nullable(),
  timezone: str(64).optional(),
  venueName: str(300),
  /** Source's own venue id, when it has one; used to link the event to the same Venue across imports. */
  venueExternalId: str(200).optional(),
  address: str(400),
  lat: lat.nullable(),
  lng: lng.nullable(),
  priceMinCents: z.number().int().min(0).nullable(),
  priceMaxCents: z.number().int().min(0).nullable(),
  currency: str(3).optional(),
  isFree: z.boolean(),
  ticketUrl: str(2000),
  externalUrl: str(2000),
  imageUrl: str(2000),
  recurrence: str(1000),
  isAdult: z.boolean(),
  citySlug: str(120).optional(),
});
export type NormalizedEvent = z.infer<typeof normalizedEventSchema>;

export const normalizedCitySchema = z.object({
  kind: z.literal("CITY"),
  externalId: str(200).min(1),
  /** enrichOnly: update an existing City (matched by geonamesId) and never create one. */
  enrichOnly: z.boolean().optional(),
  geonamesId: z.number().int().positive(),
  name: str(200).optional(),
  asciiName: str(200).optional(),
  countryCode: str(2).optional(),
  admin1Code: str(20).optional(),
  lat: lat.optional(),
  lng: lng.optional(),
  timezone: str(64).optional(),
  population: z.number().int().min(0).optional(),
  wikidataId: str(40).optional(),
});
export type NormalizedCity = z.infer<typeof normalizedCitySchema>;

export type Normalized = NormalizedVenue | NormalizedEvent | NormalizedCity;
export const normalizedSchema = z.discriminatedUnion("kind", [normalizedVenueSchema, normalizedEventSchema, normalizedCitySchema]);

export type Logger = (level: "info" | "warn" | "error", msg: string, extra?: Record<string, unknown>) => void;

export type ConnectorContext = {
  sourceKey: string;
  config: Record<string, unknown>;
  apiKey?: string;
  log: Logger;
  signal?: AbortSignal;
  /** Cities resolved by the pipeline before fetch (for connectors that need a centre point). */
  city?: { id: string; slug: string; name: string; lat: number; lng: number; timezone: string; countryCode: string } | null;
};

export type Connector = {
  id: string;
  name: string;
  entity: EntityKind;
  description: string;
  defaultConfig: Record<string, unknown>;
  /** Zod schema for the merged config; parse errors fail the job before any network call. */
  configSchema: z.ZodTypeAny;
  license: string;
  licenseUrl: string;
  attribution: string;
  commercialUse: "ALLOWED" | "RESTRICTED" | "UNVERIFIED";
  needsApiKey: boolean;
  /** Config key holding a city slug the connector is scoped to (resolved into ctx.city). */
  cityConfigKey?: string;
  beforeRun?: (ctx: ConnectorContext) => Promise<void>;
  fetch: (ctx: ConnectorContext) => AsyncIterable<unknown[]>;
  normalize: (raw: unknown, ctx: ConnectorContext) => Normalized | null;
  afterRun?: (ctx: ConnectorContext) => Promise<Record<string, unknown> | void>;
};

/** Fetch-level failure (transport, non-2xx after retries, malformed payload). Message never contains a body. */
export class SourceFetchError extends Error {}
/** Source cannot run as configured (missing key, missing licence, bad config). */
export class SourceDisabledError extends Error {}
