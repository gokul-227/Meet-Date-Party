// Suggests a starting city for a visitor: stored choice, then Cloudflare visitor-location headers (cf-iplatitude /
// cf-iplongitude / cf-ipcity / cf-ipcountry, when the zone adds them), then the browser time zone. Only cities with
// upcoming events are suggested, so a new visitor never lands on an empty city. Nothing is stored server-side.
import { db } from "@/lib/db";
import { MIN_ITEMS } from "@/lib/things-to-do";
import { landingCounts } from "@/lib/things-to-do-server";

export const DEFAULT_CITY = "berlin-de";
type Live = { slug: string; name: string; countryCode: string; timezone: string; lat: number; lng: number; week: number };

let memo: { at: number; data: Promise<Live[]> } | null = null;
/** Cities with at least MIN_ITEMS events in the next 7 days, busiest first (cached 10 minutes). */
export function liveCities(): Promise<Live[]> {
  if (!memo || Date.now() - memo.at > 10 * 60_000) {
    const data = (async () => {
      const counts = await landingCounts();
      const slugs = [...counts.values()].filter((c) => c.week >= MIN_ITEMS).map((c) => c.slug);
      const rows = await db.city.findMany({ where: { slug: { in: slugs } }, select: { slug: true, name: true, countryCode: true, timezone: true, lat: true, lng: true } });
      return rows.map((r) => ({ ...r, week: counts.get(r.slug)?.week ?? 0 })).sort((a, b) => b.week - a.week);
    })();
    memo = { at: Date.now(), data };
    data.catch(() => (memo = null));
  }
  return memo.data;
}

const km = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
  const r = Math.PI / 180;
  const x = (b.lng - a.lng) * r * Math.cos(((a.lat + b.lat) / 2) * r);
  const y = (b.lat - a.lat) * r;
  return Math.sqrt(x * x + y * y) * 6371;
};
const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

export async function suggestCity(input: { headers?: Headers; tz?: string | null; stored?: string | null }): Promise<Live & { reason: string }> {
  const live = await liveCities();
  const pick = (c: Live | undefined, reason: string) => (c ? { ...c, reason } : null);
  const h = input.headers;
  const found =
    pick(live.find((c) => c.slug === input.stored), "stored") ??
    (() => {
      const lat = Number(h?.get("cf-iplatitude")),
        lng = Number(h?.get("cf-iplongitude"));
      if (!h?.get("cf-iplatitude") || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;
      const near = live.map((c) => ({ c, d: km({ lat, lng }, c) })).filter((x) => x.d < 120).sort((a, b) => a.d - b.d)[0];
      return pick(near?.c, "location");
    })() ??
    (() => {
      const name = h?.get("cf-ipcity");
      return name ? pick(live.find((c) => fold(c.name) === fold(name)), "location") : null;
    })() ??
    pick(input.tz ? live.find((c) => c.timezone === input.tz) : undefined, "timezone") ??
    (() => {
      const cc = h?.get("cf-ipcountry")?.toUpperCase();
      return cc ? pick(live.find((c) => c.countryCode === cc), "country") : null;
    })() ??
    pick(live.find((c) => c.slug === DEFAULT_CITY) ?? live[0], "default");
  if (found) return found;
  return { slug: DEFAULT_CITY, name: "Berlin", countryCode: "DE", timezone: "Europe/Berlin", lat: 52.52, lng: 13.405, week: 0, reason: "default" };
}
