// Server-side prefetch of the API payloads a discovery page requests on its first client render (see
// components/discovery/prefetch.tsx). Payloads come from the real API route handler, called in-process, so the data,
// visibility rules and viewer-specific fields are exactly what the client would have fetched.
//
// Anonymous payloads are cached in memory for 60s keyed by API path (city + filters live in the path). Signed-in
// requests are never cached. unstable_cache is not usable here because the handler reads cookies() for the viewer.
import { cookies } from "next/headers";
import { GET } from "@/app/api/[...path]/route";
import { buildEventsQuery, parseEventFilters } from "./events-query";

const TTL_MS = 60_000;
const MAX_ENTRIES = 300;
const anonCache = new Map<string, { at: number; data: unknown }>();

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
  const hit = anonCache.get(path);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.data;
  const data = await callApi(path, cookieHeader);
  if (data !== undefined) {
    if (anonCache.size >= MAX_ENTRIES) anonCache.delete(anonCache.keys().next().value as string);
    anonCache.set(path, { at: Date.now(), data });
  }
  return data;
}

export type DiscoveryPrefetch = { me: unknown; data: Record<string, unknown> };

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
  const mePromise = callApi("me", cookieHeader).catch(() => null);
  const [head, a, b] = segments;
  const enc = encodeURIComponent;
  const urlAdult = new URLSearchParams(search).get("adult") === "1";
  const jobs: Promise<unknown>[] = [];
  if (head === "events" && !a) {
    const q = buildEventsQuery(parseEventFilters(search), null, false);
    jobs.push(get("events?" + q), get("events/facets?" + q));
  } else if (head === "events" && a && !b && !["new", "tickets", "calendar"].includes(a)) {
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
    jobs.push(get("discover?"));
  } else if (head === "venues" && a && !b && a !== "new" && a !== "favorites") {
    jobs.push(get(`venues/${enc(a)}`));
  }
  const [me] = await Promise.all([mePromise, ...jobs]);
  return { me: me ?? null, data };
}
