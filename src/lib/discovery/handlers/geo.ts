import { Prisma } from "@prisma/client";
import { readCredit } from "@/lib/media/covers";
import { db } from "@/lib/db";
import { HttpError } from "@/lib/security";
import { ok, q, qInt, qFloat, type Handler } from "../http";
import { idsNear, validNear } from "../geo";
import { CITY_SLUG_ALIASES, foldTranslit, normalizeCitySlug, splitCitySlug } from "../city-aliases";

const citySelect = { slug: true, name: true, countryCode: true, lat: true, lng: true, timezone: true, population: true, featured: true, imageUrl: true } as const;

const exists = async (slug: string) => !!(await db.city.findUnique({ where: { slug }, select: { id: true } }));

/**
 * Canonical City.slug for a readable slug, or null. Order: exact, ASCII-normalized, alias table, then a
 * country-scoped match that folds ae/oe/ue transliterations (largest population wins); a bare name with no
 * country suffix resolves to the most-populous `<name>-<cc>` city.
 */
export async function resolveCitySlug(input: string): Promise<string | null> {
  if (!input || input.length > 120) return null;
  if (await exists(input)) return input;
  const norm = normalizeCitySlug(input);
  if (norm !== input && (await exists(norm))) return norm;
  const alias = CITY_SLUG_ALIASES[norm];
  if (alias && (await exists(alias))) return alias;
  const { name, country } = splitCitySlug(norm);
  if (!country) {
    // Bare name (`berlin`, `?city=berlin`): the most-populous city whose slug is `<name>-<cc>`.
    if (!/^[a-z0-9-]{2,100}$/.test(norm)) return null;
    const bare = await db.$queryRaw<{ slug: string }[]>`
      SELECT "slug" FROM "City"
      WHERE "slug" LIKE ${norm + "-__"} AND "slug" ~ ${"^" + norm + "-[a-z]{2}$"}
      ORDER BY "population" DESC
      LIMIT 1`;
    return bare[0]?.slug ?? null;
  }
  const folded = foldTranslit(name) + "-" + country.toLowerCase();
  const rows = await db.$queryRaw<{ slug: string }[]>`
    SELECT "slug" FROM "City"
    WHERE "countryCode" = ${country}
      AND replace(replace(replace("slug", 'ae', 'a'), 'oe', 'o'), 'ue', 'u') = ${folded}
    ORDER BY "population" DESC
    LIMIT 1`;
  return rows[0]?.slug ?? null;
}

export const geoHandler: Handler = async (ctx) => {
  const [head, a] = ctx.path;
  if (head === "health" && ctx.method === "GET") {
    if (a === "live") return ok({ status: "ok" });
    if (a === "ready") {
      try {
        await db.$queryRaw`SELECT 1`;
        const [pg] = await db.$queryRaw<{ v: string }[]>`SELECT postgis_lib_version() AS v`;
        return ok({ status: "ready", postgis: pg?.v ?? null });
      } catch {
        return ok({ status: "unavailable" }, 503);
      }
    }
    return null;
  }
  if (head === "cities" && ctx.method === "GET") {
    if (!a) {
      const query = q(ctx, "q", 80)?.trim() ?? "";
      const limit = qInt(ctx, "limit", 20, 1, 50);
      const country = q(ctx, "country", 2)?.toUpperCase();
      const near = validNear(qFloat(ctx, "lat"), qFloat(ctx, "lng"), qFloat(ctx, "radiusKm") ?? 50);
      if (near) {
        const rows = await idsNear("City", near, limit);
        const cities = await db.city.findMany({ where: { id: { in: rows.map((r) => r.id) } }, select: { id: true, ...citySelect } });
        const order = new Map(rows.map((r, i) => [r.id, i]));
        return ok(cities.sort((x, y) => order.get(x.id)! - order.get(y.id)!).map(({ id: _id, ...c }) => c));
      }
      if (!query)
        return ok(
          await db.city.findMany({
            where: country ? { countryCode: country } : { featured: true },
            orderBy: [{ population: "desc" }],
            take: limit,
            select: citySelect,
          }),
        );
      // Trigram + prefix search over ASCII names, population as tie-breaker.
      const like = query.replace(/[%_\\]/g, "") + "%";
      const rows = await db.$queryRaw<{ id: string }[]>`
        SELECT "id" FROM "City"
        WHERE ("asciiName" ILIKE ${like} OR "name" ILIKE ${like} OR "asciiName" % ${query})
        ${country ? Prisma.sql`AND "countryCode" = ${country}` : Prisma.empty}
        ORDER BY ("asciiName" ILIKE ${like}) DESC, "population" DESC
        LIMIT ${limit}`;
      const cities = await db.city.findMany({ where: { id: { in: rows.map((r) => r.id) } }, select: { id: true, ...citySelect } });
      const order = new Map(rows.map((r, i) => [r.id, i]));
      return ok(cities.sort((x, y) => order.get(x.id)! - order.get(y.id)!).map(({ id: _id, ...c }) => c));
    }
    if (a === "suggest") {
      // Starting city for onboarding and the landing page: visitor-location headers, then the browser time zone.
      const { suggestCity, liveCities } = await import("@/lib/city-suggest");
      const best = await suggestCity({ headers: ctx.req.headers, tz: q(ctx, "tz", 60), stored: q(ctx, "stored", 120) });
      const popular = (await liveCities()).slice(0, qInt(ctx, "limit", 12, 1, 30));
      return ok({ suggested: best, popular });
    }
    if (a === "resolve") {
      const slug = await resolveCitySlug(q(ctx, "slug", 120) ?? "");
      if (!slug) throw new HttpError(404, "City not found.");
      return ok({ slug });
    }
    const slug = await resolveCitySlug(a);
    if (!slug) throw new HttpError(404, "City not found.");
    const city = await db.city.findUnique({
      where: { slug },
      select: {
        ...citySelect,
        id: true,
        imageCredit: true,
        country: { select: { name: true, code: true } },
        neighborhoods: { select: { id: true, name: true }, orderBy: { name: "asc" }, take: 200 },
      },
    });
    if (!city) throw new HttpError(404, "City not found.");
    // Only what the page can show: no drafts, past events, closed places or removed communities. Counted for this city
    // alone (a relation `_count` would group every event in the database).
    const [venues, events, communities] = await Promise.all([
      db.venue.count({ where: { cityId: city.id, status: "ACTIVE" } }),
      db.event.count({ where: { cityId: city.id, status: "PUBLISHED", visibility: "PUBLIC", schedule: { effectiveEnd: { gt: new Date() } } } }),
      db.community.count({ where: { cityId: city.id, removed: false, visibility: "PUBLIC" } }),
    ]);
    // `redirectTo` tells the UI to replace /cities/<alias> with the canonical URL.
    return ok({ ...city, _count: { venues, events, communities }, imageCredit: readCredit(city.imageCredit), redirectTo: slug !== a ? `/cities/${slug}` : null });
  }
  if (head === "geo" && a === "countries" && ctx.method === "GET")
    return ok(await db.country.findMany({ orderBy: { name: "asc" }, select: { code: true, name: true, continent: true, _count: { select: { cities: true } } } }));
  return null;
};
