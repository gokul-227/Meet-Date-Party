// Client-safe helpers for the /cities hub page.
// Never uses shared AI/fallback illustrations for cities without a real photo.

export type HubCity = {
  slug: string;
  name: string;
  countryCode: string;
  countryName: string;
  lat: number;
  lng: number;
  timezone: string;
  population: number;
  imageUrl: string;
  imageAuthor?: string | null;
  imageLicense?: string | null;
  upcomingEventCount: number;
};

/** Returns true only for real, external https:// per-city photos (never /covers/ shared illustrations). */
export function hasRealCityPhoto(imageUrl: string | null | undefined): boolean {
  if (!imageUrl) return false;
  const trimmed = imageUrl.trim();
  if (!trimmed || trimmed.startsWith("/covers/")) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

/** ISO 3166-1 alpha-2 country code -> regional-indicator flag emoji, or empty string if invalid. */
export function countryFlagEmoji(countryCode: string | null | undefined): string {
  if (!countryCode) return "";
  const code = countryCode.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(code)) return "";
  const base = 0x1f1e6;
  return String.fromCodePoint(base + code.charCodeAt(0) - 65, base + code.charCodeAt(1) - 65);
}

/** Concise 2-character city monogram used when no real per-city photo exists. */
export function cityInitials(name: string | null | undefined): string {
  const clean = (name ?? "").trim();
  if (!clean) return "??";
  const parts = clean
    .split(/[\s\-–—/]+/)
    .map((p) => p.replace(/^[^\p{L}\p{N}]+/u, ""))
    .filter(Boolean);
  if (parts.length >= 2) {
    return (Array.from(parts[0])[0] + Array.from(parts[1])[0]).toUpperCase();
  }
  const chars = Array.from(parts[0] ?? clean);
  return chars.slice(0, 2).join("").toUpperCase() || "??";
}

/** Honest upcoming-event count text for a city card. */
export function upcomingEventsText(count: number): string {
  const n = Number.isFinite(count) && count > 0 ? Math.floor(count) : 0;
  if (n === 0) return "No upcoming events";
  if (n === 1) return "1 upcoming event";
  return `${new Intl.NumberFormat("en").format(n)} upcoming events`;
}

/** Sorts cities with real upcoming events first, then by population and name. */
export function sortHubCities(cities: readonly HubCity[]): HubCity[] {
  return [...cities].sort((a, b) => {
    if (a.upcomingEventCount !== b.upcomingEventCount) return b.upcomingEventCount - a.upcomingEventCount;
    if (a.population !== b.population) return b.population - a.population;
    return a.name.localeCompare(b.name);
  });
}

/** Case- and diacritic-insensitive filter by city name, country name or country code. */
export function filterHubCities(cities: readonly HubCity[], query: string): HubCity[] {
  const fold = (s: string) =>
    s
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim();
  const q = fold(query);
  if (!q) return [...cities];
  return cities.filter((c) => fold(c.name).includes(q) || fold(c.countryName).includes(q) || fold(c.countryCode) === q);
}
