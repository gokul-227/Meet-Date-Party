// football-data.org v4 (https://www.football-data.org). Free tier: 12 competitions, 10 requests/minute; key in
// X-Auth-Token (stored encrypted on the source). We throttle on X-Requests-Available-Minute /
// X-RequestCounter-Reset. Each SCHEDULED/TIMED match becomes a sports event in the HOME team's city: the club
// address (from /competitions/{code}/teams, cached per run — same venue/address fields as /teams/{id}) is
// matched against existing City rows; unmatched matches are skipped. Only team/competition names are stored.
// Terms (football-data.org/about §7.1) require the attribution below; commercial use is not addressed → UNVERIFIED.
import { z } from "zod";
import { politeFetch, requireArray } from "../http";
import { createCityResolver } from "../sports-geo";
import { cleanText } from "../text";
import { SourceFetchError, type Connector, type ConnectorContext, type NormalizedEvent } from "../types";

export const FOOTBALL_DATA_API = "https://api.football-data.org/v4";
export const FOOTBALL_DATA_FREE_COMPETITIONS = ["PL", "ELC", "BL1", "PD", "SA", "FL1", "DED", "PPL", "CL", "BSA", "EC", "WC"];

export type FdTeam = { id?: number; name?: string; shortName?: string; venue?: string | null; address?: string | null; area?: { name?: string; code?: string } | null };
export type FdMatch = {
  id?: number; utcDate?: string; status?: string; matchday?: number | null; stage?: string | null;
  homeTeam?: { id?: number | null; name?: string | null; crest?: string | null } | null; awayTeam?: { id?: number | null; name?: string | null } | null;
  competition?: { name?: string; code?: string } | null;
};
/** Raw record yielded by fetch(): the match plus the resolved home venue/city. */
export type FdRaw = { match: FdMatch; venue: string; address: string; citySlug: string };

export function normalizeFdMatch(r: FdRaw): NormalizedEvent | null {
  const m = r.match;
  const home = cleanText(m.homeTeam?.name, 120), away = cleanText(m.awayTeam?.name, 120);
  if (!m.id || !home || !away || !m.utcDate || !r.citySlug) return null;
  if (m.status && !["SCHEDULED", "TIMED"].includes(m.status)) return null;
  const start = new Date(m.utcDate);
  if (Number.isNaN(start.getTime())) return null;
  const comp = cleanText(m.competition?.name, 80);
  const title = cleanText(`${home} vs ${away}${comp ? ` — ${comp}` : ""}`, 300);
  const url = `https://www.football-data.org/match/${m.id}`;
  return {
    kind: "EVENT",
    externalId: String(m.id),
    title,
    description: cleanText([comp, m.matchday ? `Matchday ${m.matchday}` : "", r.venue].filter(Boolean).join(" · "), 8000),
    category: "sports",
    genres: ["football"],
    tags: ["sports", "football", ...(m.competition?.code ? [m.competition.code.toLowerCase()] : [])],
    startsAt: start,
    endsAt: new Date(start.getTime() + 2 * 3600_000),
    venueName: cleanText(r.venue, 300),
    address: cleanText(r.address, 400),
    lat: null,
    lng: null,
    priceMinCents: null,
    priceMaxCents: null,
    isFree: false,
    ticketUrl: "",
    externalUrl: url,
    // Club crest hosted by football-data.org (crests.football-data.org), hotlinked, never copied.
    imageUrl: /^https:\/\/crests\.football-data\.org\//.test(m.homeTeam?.crest ?? "") ? String(m.homeTeam!.crest) : "",
    recurrence: "",
    isAdult: false,
    citySlug: r.citySlug,
  };
}

const configSchema = z.object({
  competitions: z.array(z.string().regex(/^[A-Z0-9]{2,4}$/)).min(1).max(20).default(FOOTBALL_DATA_FREE_COMPETITIONS),
  /** Only matches within this many days. */
  horizonDays: z.number().int().min(1).max(400).default(180),
});

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Wait time implied by the rate-limit headers (0 when calls remain in the current minute). */
export function throttleDelayMs(available: string | null, reset: string | null): number {
  const a = Number(available);
  if (available === null || !Number.isFinite(a) || a > 1) return 0;
  const r = Number(reset);
  return (Number.isFinite(r) && r > 0 ? Math.min(r, 65) : 60) * 1000 + 500;
}

async function fdGet<T>(path: string, ctx: ConnectorContext, label: string): Promise<T | null> {
  try {
    const res = await politeFetch(`${FOOTBALL_DATA_API}${path}`, {
      headers: { "X-Auth-Token": ctx.apiKey!, Accept: "application/json" }, minIntervalMs: 6500, signal: ctx.signal, label,
    });
    const wait = throttleDelayMs(res.headers.get("x-requests-available-minute"), res.headers.get("x-requestcounter-reset"));
    const body = (await res.json().catch(() => {
      throw new SourceFetchError(`${label}: malformed JSON`);
    })) as T;
    if (wait) {
      ctx.log("info", "football-data rate limit reached; waiting", { ms: wait });
      await sleep(wait);
    }
    return body;
  } catch (e) {
    // 403 = competition not in the plan; skip it instead of failing the whole run.
    if (e instanceof SourceFetchError && /HTTP (403|404)/.test(e.message)) {
      ctx.log("warn", "football-data competition unavailable", { label, error: e.message });
      return null;
    }
    throw e;
  }
}

export const footballData: Connector = {
  id: "football-data",
  name: "football-data.org (needs API key)",
  entity: "EVENT",
  description: "Upcoming football matches for the free-tier competitions, placed in the home club's city.",
  defaultConfig: { competitions: FOOTBALL_DATA_FREE_COMPETITIONS, horizonDays: 180 },
  configSchema,
  license: "football-data.org Terms & Conditions",
  licenseUrl: "https://www.football-data.org/about",
  attribution: "Football data provided by the Football-Data.org API",
  commercialUse: "UNVERIFIED",
  needsApiKey: true,
  async *fetch(ctx) {
    const cfg = configSchema.parse(ctx.config);
    if (!ctx.apiKey) throw new Error("football-data.org API key missing.");
    const cities = createCityResolver();
    const teams = new Map<number, { venue: string; address: string; citySlug: string | null }>();
    const until = Date.now() + cfg.horizonDays * 86_400_000;
    for (const code of cfg.competitions) {
      const t = await fdGet<{ teams?: unknown }>(`/competitions/${code}/teams`, ctx, `football-data ${code} teams`);
      if (!t) continue;
      for (const team of requireArray(t.teams, "teams") as FdTeam[]) {
        if (!team.id || teams.has(team.id)) continue;
        const iso2 = await cities.country(team.area?.code, team.area?.name);
        const city = team.address ? await cities.inAddress(team.address, iso2) : null;
        teams.set(team.id, { venue: cleanText(team.venue, 300), address: cleanText(team.address, 400), citySlug: city?.slug ?? null });
      }
      const m = await fdGet<{ matches?: unknown }>(`/competitions/${code}/matches?status=SCHEDULED,TIMED`, ctx, `football-data ${code} matches`);
      if (!m) continue;
      const out: FdRaw[] = [];
      let skipped = 0;
      for (const match of requireArray(m.matches, "matches") as FdMatch[]) {
        if (!match.utcDate || Date.parse(match.utcDate) > until) continue;
        const home = match.homeTeam?.id ? teams.get(match.homeTeam.id) : undefined;
        if (!home?.citySlug) {
          skipped++;
          continue;
        }
        out.push({ match, venue: home.venue, address: home.address, citySlug: home.citySlug });
      }
      ctx.log("info", "football-data competition", { code, matches: out.length, skippedNoCity: skipped });
      if (out.length) yield out;
    }
  },
  normalize(raw) {
    return normalizeFdMatch(raw as FdRaw);
  },
};
