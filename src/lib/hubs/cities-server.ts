// Server data loader for /cities. Reads featured cities, country names and real upcoming public event counts.
import { db } from "@/lib/db";
import { readCredit } from "@/lib/media/covers";
import { hasRealCityPhoto, sortHubCities, type HubCity } from "./cities-logic";

export const HUB_CITIES_LIMIT = 48;

export async function loadHubCities(limit = HUB_CITIES_LIMIT): Promise<HubCity[]> {
  const take = Math.min(Math.max(Math.floor(limit), 1), 100);
  const rows = await db.city.findMany({
    where: { featured: true },
    orderBy: [{ population: "desc" }, { name: "asc" }],
    take,
    select: {
      id: true,
      slug: true,
      name: true,
      countryCode: true,
      lat: true,
      lng: true,
      timezone: true,
      population: true,
      imageUrl: true,
      imageCredit: true,
      country: { select: { name: true } },
    },
  });

  if (rows.length === 0) return [];

  const now = new Date();
  const counts = await db.event.groupBy({
    by: ["cityId"],
    where: {
      cityId: { in: rows.map((r) => r.id) },
      visibility: "PUBLIC",
      status: "PUBLISHED",
      isAdult: false,
      NOT: { venue: { adultOnly: true } },
      OR: [{ startsAt: { gte: now } }, { endsAt: { gte: now } }],
    },
    _count: { _all: true },
  });
  const countMap = new Map(counts.map((c) => [c.cityId, c._count._all]));

  const cities: HubCity[] = rows.map((r) => {
    const photo = hasRealCityPhoto(r.imageUrl) ? r.imageUrl.trim() : "";
    const credit = photo ? readCredit(r.imageCredit) : null;
    return {
      slug: r.slug,
      name: r.name,
      countryCode: r.countryCode,
      countryName: r.country.name,
      lat: r.lat,
      lng: r.lng,
      timezone: r.timezone,
      population: r.population,
      imageUrl: photo,
      imageAuthor: credit?.author ?? null,
      imageLicense: credit?.license ?? null,
      upcomingEventCount: countMap.get(r.id) ?? 0,
    };
  });

  return sortHubCities(cities);
}
