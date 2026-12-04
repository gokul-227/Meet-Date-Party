// TheSportsDB v1 (https://www.thesportsdb.com/documentation). The old free key "3" is disabled; the public test
// key "123" works without signup but is heavily limited (eventsnextleague returns 1 event, eventsday 3 per sport)
// and rate limited. Terms (docs_terms_of_use.php): the free key is for developing/testing; commercial apps need a
// paid subscription → commercialUse RESTRICTED (seeded disabled). Attribution is not required but credited.
// Events are placed in the venue's city (event strCity, else /lookupvenue strLocation) matched against existing
// City rows; unmatched events are skipped. Leagues already covered by football-data.org are excluded.
import { z } from "zod";
import { fetchJson } from "../http";
import { createCityResolver } from "../sports-geo";
import { cleanText, httpOrEmpty } from "../text";
import type { Connector, NormalizedEvent } from "../types";

export const TSDB_API = "https://www.thesportsdb.com/api/v1/json";
/** NBA, NFL, NHL, MLB, MLS, EuroLeague, Scottish/Belgian/Turkish/Greek/Austrian top flights, F1. */
export const TSDB_DEFAULT_LEAGUES = [4387, 4391, 4380, 4424, 4346, 4546, 4330, 4338, 4339, 4336, 4621, 4370];
/** TheSportsDB ids of competitions imported from football-data.org (PL, ELC, BL1, SA, FL1, PD, DED, PPL, CL, BSA). */
export const TSDB_FOOTBALL_DATA_LEAGUES = new Set(["4328", "4329", "4331", "4332", "4334", "4335", "4337", "4344", "4480", "4351"]);

export type TsdbEvent = {
  idEvent?: string; strEvent?: string | null; strTimestamp?: string | null; dateEvent?: string | null; strTime?: string | null;
  strSport?: string | null; idLeague?: string | null; strLeague?: string | null; strHomeTeam?: string | null; strAwayTeam?: string | null;
  idVenue?: string | null; strVenue?: string | null; strCity?: string | null; strCountry?: string | null; strStatus?: string | null;
  strPostponed?: string | null; strThumb?: string | null;
};
export type TsdbRaw = { event: TsdbEvent; citySlug: string };

const SPORT_TAG: Record<string, string> = { Soccer: "football", Basketball: "basketball", "American Football": "american-football", "Ice Hockey": "ice-hockey", Baseball: "baseball", Motorsport: "motorsport", Tennis: "tennis" };

export function tsdbStart(e: TsdbEvent): Date | null {
  const ts = e.strTimestamp || (e.dateEvent && e.strTime ? `${e.dateEvent}T${e.strTime}` : null);
  if (!ts) return null;
  const d = new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(ts) ? ts : `${ts}Z`);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function normalizeTsdbEvent(r: TsdbRaw): NormalizedEvent | null {
  const e = r.event;
  if (!e.idEvent || !r.citySlug) return null;
  if (e.strPostponed === "yes" || (e.strStatus && !/^(NS|Not Started|TBD|)$/i.test(e.strStatus))) return null;
  const start = tsdbStart(e);
  if (!start) return null;
  const league = cleanText(e.strLeague, 80);
  const base = e.strHomeTeam && e.strAwayTeam ? `${cleanText(e.strHomeTeam, 120)} vs ${cleanText(e.strAwayTeam, 120)}` : cleanText(e.strEvent, 240);
  if (!base) return null;
  const sport = SPORT_TAG[e.strSport ?? ""] ?? cleanText(e.strSport, 40).toLowerCase().replace(/\s+/g, "-");
  return {
    kind: "EVENT",
    externalId: String(e.idEvent),
    title: cleanText(league && !base.includes(league) ? `${base} — ${league}` : base, 300),
    description: cleanText([league, e.strVenue].filter(Boolean).join(" · "), 8000),
    category: "sports",
    genres: sport ? [sport] : [],
    tags: ["sports", ...(sport ? [sport] : [])],
    startsAt: start,
    endsAt: null,
    venueName: cleanText(e.strVenue, 300),
    address: "",
    lat: null,
    lng: null,
    priceMinCents: null,
    priceMaxCents: null,
    isFree: false,
    ticketUrl: "",
    externalUrl: httpOrEmpty(`https://www.thesportsdb.com/event/${e.idEvent}`),
    imageUrl: "",
    recurrence: "",
    isAdult: false,
    citySlug: r.citySlug,
  };
}

const configSchema = z.object({
  leagueIds: z.array(z.number().int().positive()).max(50).default(TSDB_DEFAULT_LEAGUES),
  /** Also scan eventsday for these sports over the next N days (3 events per call on the test key). */
  sports: z.array(z.string().min(1).max(40)).max(10).default(["Basketball", "American Football", "Ice Hockey", "Baseball", "Soccer"]),
  days: z.number().int().min(0).max(30).default(7),
  apiKey: z.string().regex(/^\d+$/).default("123"),
});

export const thesportsdb: Connector = {
  id: "thesportsdb",
  name: "TheSportsDB (public test key)",
  entity: "EVENT",
  description: "Upcoming NBA/NFL/NHL/MLB/MLS/EuroLeague/European football/F1 events placed in the venue city. Test key is very limited.",
  defaultConfig: { leagueIds: TSDB_DEFAULT_LEAGUES, days: 7 },
  configSchema,
  license: "TheSportsDB Terms of Use",
  licenseUrl: "https://www.thesportsdb.com/docs_terms_of_use.php",
  attribution: "Data from TheSportsDB",
  commercialUse: "RESTRICTED",
  needsApiKey: false,
  async *fetch(ctx) {
    const cfg = configSchema.parse(ctx.config);
    const base = `${TSDB_API}/${cfg.apiKey}`;
    const get = <T>(path: string) => fetchJson<T>(`${base}/${path}`, { minIntervalMs: 3000, signal: ctx.signal, label: "TheSportsDB" });
    const cities = createCityResolver();
    const venueCity = new Map<string, string | null>();
    const seen = new Set<string>();
    const events: TsdbEvent[] = [];
    for (const id of cfg.leagueIds) events.push(...((await get<{ events?: TsdbEvent[] | null }>(`eventsnextleague.php?id=${id}`)).events ?? []));
    for (let d = 0; d < cfg.days; d++) {
      const day = new Date(Date.now() + d * 86_400_000).toISOString().slice(0, 10);
      for (const s of cfg.sports) events.push(...((await get<{ events?: TsdbEvent[] | null }>(`eventsday.php?d=${day}&s=${encodeURIComponent(s)}`)).events ?? []));
    }
    const out: TsdbRaw[] = [];
    let skipped = 0;
    for (const e of events) {
      if (!e.idEvent || seen.has(e.idEvent)) continue;
      seen.add(e.idEvent);
      if (e.idLeague && TSDB_FOOTBALL_DATA_LEAGUES.has(e.idLeague)) continue;
      const start = tsdbStart(e);
      if (!start || start.getTime() < Date.now()) continue;
      let cityName = cleanText(e.strCity, 120).split(",")[0]!.trim();
      if (!cityName && e.idVenue) {
        if (!venueCity.has(e.idVenue)) {
          const v = (await get<{ venues?: { strLocation?: string | null }[] | null }>(`lookupvenue.php?id=${e.idVenue}`)).venues?.[0];
          venueCity.set(e.idVenue, cleanText(v?.strLocation, 120).split(",")[0]!.trim() || null);
        }
        cityName = venueCity.get(e.idVenue) ?? "";
      }
      const iso2 = await cities.country(null, e.strCountry);
      const city = cityName ? await cities.byName(cityName, iso2) : null;
      if (!city) {
        skipped++;
        continue;
      }
      out.push({ event: e, citySlug: city.slug });
    }
    ctx.log("info", "thesportsdb events", { fetched: seen.size, matched: out.length, skippedNoCity: skipped });
    if (out.length) yield out;
  },
  normalize(raw) {
    return normalizeTsdbEvent(raw as TsdbRaw);
  },
};
