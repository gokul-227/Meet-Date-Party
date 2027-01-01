// Server-side prefetch of the API payloads a discovery page requests on its first client render (see
// components/discovery/prefetch.tsx). Payloads come from the real API route handler, called in-process, so the data,
// visibility rules and viewer-specific fields are exactly what the client would have fetched.
//
// Anonymous payloads are cached in an in-memory LRU for 3 min (stale-while-revalidate, concurrent misses coalesced),
// keyed by API path (city + filters live in the path). Signed-in requests are never cached. unstable_cache is not usable here because the handler reads cookies() for the viewer.
import { cookies } from "next/headers";
import { GET } from "@/app/api/[...path]/route";
import { NIGHTLIFE_EVERYWHERE, buildEventsQuery, parseEventFilters } from "./events-query";
import { TtlCache } from "@/lib/ttl-cache";
import type { Creator } from "@/lib/types";
import type { ProfileData } from "@/components/experience";
import { viewerHomeCity } from "@/lib/home-city";

const anonCache = new TtlCache<unknown>(180_000, 300);

async function callApi(path: string, cookieHeader: string): Promise<unknown> {
  const url = new URL("/api/" + path, "http://internal.local");
  const res = await GET(new Request(url, { headers: cookieHeader ? { cookie: cookieHeader } : {} }), {
    params: Promise.resolve({ path: url.pathname.slice("/api/".length).split("/").map(decodeURIComponent) }),
  });
  if (res.status !== 200) return undefined;
  return res.json();
}

async function load(path: string, cookieHeader: string, anonymous: boolean): Promise<unknown> {
  if (!anonymous) return callApi(path, cookieHeader);
  return anonCache.get(path, () => callApi(path, ""), (d) => d !== undefined);
}

/**
 * What /creators and /<username> load on mount, for visitors without a session: the page then arrives with its
 * content (for search engines and the first paint). Members keep loading in the browser.
 */
export async function prefetchCreatorPage(route: string) {
  if ((await cookies()).has("fo_session")) return undefined;
  const [username, sub] = route.split("/").filter(Boolean);
  const path = route === "/creators" ? "creators" : `profile/${encodeURIComponent(username)}${sub === "media" ? "?media=true" : ""}`;
  const data = await load(path, "", true).catch(() => undefined);
  if (!data) return undefined;
  return route === "/creators" ? { creators: data as Creator[] } : { profile: data as ProfileData };
}

type CityChoice = { slug: string; name: string; countryCode: string; lat: number; lng: number; timezone: string };
export type DiscoveryPrefetch = { me: unknown; data: Record<string, unknown>; city: CityChoice | null };

/** API paths requested on mount for a public discovery route, in the exact form the client builds them. */
export async function prefetchDiscovery(segments: string[], search: string): Promise<DiscoveryPrefetch> {
  const jar = await cookies();
  const cookieHeader = jar
    .getAll()
    .map((c) => `${c.name}=${encodeURIComponent(c.value)}`)
    .join("; ");
  const anonymous = !jar.has("fo_session");
  const data: Record<string, unknown> = {};
  const get = async (path: string) => {
    try {
      const v = await load(path, cookieHeader, anonymous);
      if (v !== undefined) data[path] = v;
      return v;
    } catch {
      return undefined; // prefetch is best effort: the client fetches anything missing
    }
  };
  const mePromise = anonymous ? Promise.resolve(null) : callApi("me", cookieHeader).catch(() => null);
  const [head, a, b] = segments;
  const enc = encodeURIComponent;
  const urlAdult = new URLSearchParams(search).get("adult") === "1";
  // The visitor's saved city (set by the city selector): render with it so the client does not swap the list later.
  let city: CityChoice | null = null;
  const savedSlug = jar.get("mdp_city")?.value;
  if (savedSlug && /^[a-z0-9-]{1,80}$/.test(savedSlug)) {
    const c = (await get(`cities/${savedSlug}`)) as Partial<CityChoice> & { redirectTo?: string | null } | undefined;
    if (c?.slug && typeof c.lat === "number" && typeof c.lng === "number")
      city = { slug: c.slug, name: c.name ?? c.slug, countryCode: c.countryCode ?? "", lat: c.lat, lng: c.lng, timezone: c.timezone ?? "UTC" };
  }
  // No choice saved in this browser: a member's home city is the next best answer.
  if (!city && !anonymous) city = await viewerHomeCity().catch(() => null);
  const jobs: Promise<unknown>[] = [];
  if (head === "events" && !a) {
    const q = buildEventsQuery(parseEventFilters(search), city?.slug ?? null, false);
    jobs.push(get("events?" + q), get("events/facets?" + q));
    if (city) jobs.push(get(`events?city=${city.slug}&sort=popularity&limit=4`));
  } else if (head === "events" && a && !b && !["new", "import", "tickets", "calendar"].includes(a)) {
    jobs.push(
      get(`events/${enc(a)}${urlAdult ? "?adult=1" : ""}`).then((d) => {
        const venue = (d as { venue?: { slug: string } | null } | undefined)?.venue;
        return venue ? get(`events?venue=${venue.slug}&limit=5`) : undefined;
      }),
    );
  } else if (head === "cities" && a && !b) {
    jobs.push(
      get(`cities/${enc(a)}`).then((c) => {
        const city = c as { slug?: string; redirectTo?: string | null } | undefined;
        return city?.slug && !city.redirectTo ? get(`discover?city=${city.slug}`) : undefined;
      }),
    );
  } else if (head === "discover" && !a) {
    jobs.push(get(`discover?${city ? `city=${city.slug}` : ""}`));
  } else if (head === "nightlife" && !a) {
    jobs.push(get(city ? `events/nightlife-guide?city=${city.slug}&preset=tonight` : NIGHTLIFE_EVERYWHERE));
  } else if (head === "venues" && a && !b && a !== "new" && a !== "favorites") {
    jobs.push(get(`venues/${enc(a)}`));
  }
  const [me] = await Promise.all([mePromise, ...jobs]);
  return { me: me ?? null, data, city };
}
