import { describe, expect, it } from "vitest";
import {
  cityInitials,
  countryFlagEmoji,
  filterHubCities,
  hasRealCityPhoto,
  sortHubCities,
  upcomingEventsText,
  type HubCity,
} from "@/lib/hubs/cities-logic";

const city = (over: Partial<HubCity>): HubCity => ({
  slug: "berlin-de",
  name: "Berlin",
  countryCode: "DE",
  countryName: "Germany",
  lat: 52.52,
  lng: 13.405,
  timezone: "Europe/Berlin",
  population: 3_600_000,
  imageUrl: "",
  upcomingEventCount: 0,
  ...over,
});

describe("cities hub logic", () => {
  it("accepts only real https per-city photos and rejects shared /covers/ illustrations", () => {
    expect(hasRealCityPhoto("https://upload.wikimedia.org/wikipedia/commons/a/b/Berlin.jpg")).toBe(true);
    expect(hasRealCityPhoto("/covers/city/berlin-de/0.webp")).toBe(false);
    expect(hasRealCityPhoto("/covers/city/0.webp")).toBe(false);
    expect(hasRealCityPhoto("http://example.com/city.jpg")).toBe(false);
    expect(hasRealCityPhoto("")).toBe(false);
    expect(hasRealCityPhoto(null)).toBe(false);
    expect(hasRealCityPhoto("not a url")).toBe(false);
  });

  it("converts valid ISO alpha-2 country codes to flag emoji", () => {
    expect(countryFlagEmoji("DE")).toBe("🇩🇪");
    expect(countryFlagEmoji("fi")).toBe("🇫🇮");
    expect(countryFlagEmoji(" US ")).toBe("🇺🇸");
    expect(countryFlagEmoji("DEU")).toBe("");
    expect(countryFlagEmoji("1A")).toBe("");
    expect(countryFlagEmoji(null)).toBe("");
  });

  it("builds concise city initials", () => {
    expect(cityInitials("Berlin")).toBe("BE");
    expect(cityInitials("New York City")).toBe("NY");
    expect(cityInitials("Saint-Étienne")).toBe("SÉ");
    expect(cityInitials("")).toBe("??");
  });

  it("formats honest upcoming event counts", () => {
    expect(upcomingEventsText(0)).toBe("No upcoming events");
    expect(upcomingEventsText(-3)).toBe("No upcoming events");
    expect(upcomingEventsText(Number.NaN)).toBe("No upcoming events");
    expect(upcomingEventsText(1)).toBe("1 upcoming event");
    expect(upcomingEventsText(1234)).toBe("1,234 upcoming events");
  });

  it("sorts cities by upcoming event count, then population, then name", () => {
    const sorted = sortHubCities([
      city({ slug: "empty-big", name: "Big", population: 9_000_000, upcomingEventCount: 0 }),
      city({ slug: "active-small", name: "Small", population: 300_000, upcomingEventCount: 15 }),
      city({ slug: "tie-b", name: "Beta", population: 1_000_000, upcomingEventCount: 5 }),
      city({ slug: "tie-a", name: "Alpha", population: 1_000_000, upcomingEventCount: 5 }),
    ]);
    expect(sorted.map((c) => c.slug)).toEqual(["active-small", "tie-a", "tie-b", "empty-big"]);
  });

  it("filters cities by name, country name, diacritics and country code", () => {
    const list = [
      city({ slug: "zurich-ch", name: "Zürich", countryCode: "CH", countryName: "Switzerland" }),
      city({ slug: "helsinki-fi", name: "Helsinki", countryCode: "FI", countryName: "Finland" }),
    ];
    expect(filterHubCities(list, "zurich").map((c) => c.slug)).toEqual(["zurich-ch"]);
    expect(filterHubCities(list, "finland").map((c) => c.slug)).toEqual(["helsinki-fi"]);
    expect(filterHubCities(list, "fi").map((c) => c.slug)).toEqual(["helsinki-fi"]);
    expect(filterHubCities(list, "").length).toBe(2);
  });
});
