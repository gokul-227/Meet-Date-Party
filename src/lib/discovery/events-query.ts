// /events filter state <-> API query string. Shared by the client listing and the server prefetch, so the page's
// first-render API path is computed identically on both sides.
export type EventFilters = { q: string; preset: string; category: string[]; genre: string[]; free: boolean; priceMax: string; sort: string; radiusKm: string; from: string; to: string };

export function parseEventFilters(search: string): EventFilters {
  const p = new URLSearchParams(search);
  const list = (k: string) => (p.get(k) ?? "").split(",").filter(Boolean);
  return { q: p.get("q") ?? "", preset: p.get("preset") ?? "upcoming", category: list("category"), genre: list("genre"), free: p.get("free") === "1", priceMax: p.get("priceMax") ?? "", sort: p.get("sort") ?? "date", radiusKm: p.get("radiusKm") ?? "", from: p.get("from") ?? "", to: p.get("to") ?? "" };
}

/** Club nights in every city: what /nightlife lists until the visitor chooses a city. */
export const NIGHTLIFE_EVERYWHERE = "events?preset=upcoming&category=techno,dj-night,nightlife&limit=24";

export function buildEventsQuery(x: EventFilters, citySlug: string | null, adult: boolean) {
  const p = new URLSearchParams();
  if (citySlug) p.set("city", citySlug);
  if (x.q) p.set("q", x.q);
  p.set("preset", x.preset);
  if (x.preset === "custom") {
    if (x.from) p.set("from", x.from);
    if (x.to) p.set("to", x.to);
  }
  if (x.category.length) p.set("category", x.category.join(","));
  if (x.genre.length) p.set("genre", x.genre.join(","));
  if (x.free) p.set("free", "1");
  if (x.priceMax) p.set("priceMax", x.priceMax);
  if (x.sort !== "date") p.set("sort", x.sort);
  if (x.sort === "distance" && x.radiusKm) p.set("radiusKm", x.radiusKm);
  if (adult) p.set("adult", "1");
  return p.toString();
}
