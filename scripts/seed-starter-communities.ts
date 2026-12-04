// Seeds official, clearly labelled Meet-Date-Party starter communities for the top cities.
// Idempotent: the system owner and every community are upserted by unique keys; existing rows are left alone.
// No members, posts or people are created. Dry run by default; pass --apply to write.
//   DATABASE_URL="$NEON_URL" npx tsx scripts/seed-starter-communities.ts [--apply]
import { PrismaClient } from "@prisma/client";
import { OFFICIAL_EMAIL, OFFICIAL_USERNAME } from "../src/lib/official";

const CITIES = [
  // Europe
  "berlin-de", "barcelona-es", "helsinki-fi", "madrid-es", "paris-fr", "london-gb", "lisbon-pt", "amsterdam-nl",
  "munich-de", "hamburg-de", "rome-it", "copenhagen-dk", "dublin-ie", "stockholm-se", "vienna-at", "prague-cz",
  "warsaw-pl", "nantes-fr",
  // North America (cities with imported events)
  "new-york-city-us", "los-angeles-us", "san-francisco-us", "chicago-us", "miami-us", "las-vegas-us", "boston-us", "toronto-ca",
];

type Tpl = { key: string; category: string; name: (c: string) => string; description: (c: string) => string };
const TEMPLATES: Tpl[] = [
  {
    key: "nightlife",
    category: "NIGHTLIFE",
    name: (c) => `${c} Nightlife`,
    description: (c) =>
      `Official Meet-Date-Party community for going out in ${c}: club nights, bars and parties. Share what's on, ask who's going and plan nights out together. Run by the Meet-Date-Party team.`,
  },
  {
    key: "concerts",
    category: "MUSIC",
    name: (c) => `${c} Concerts`,
    description: (c) =>
      `Official Meet-Date-Party community for live music in ${c}: gigs, concerts and festivals. Find people to go with and swap recommendations. Run by the Meet-Date-Party team.`,
  },
  {
    key: "new-in",
    category: "SOCIAL",
    name: (c) => `New in ${c}`,
    description: (c) =>
      `Official Meet-Date-Party community for people who just moved to ${c} or want to widen their circle. Say hi, ask for tips and meet up at events. Run by the Meet-Date-Party team.`,
  },
  {
    key: "singles",
    category: "DATING",
    name: (c) => `${c} Singles Events`,
    description: (c) =>
      `Official Meet-Date-Party community for singles in ${c}: speed dating, singles nights and social events where meeting someone is the point. 18+. Run by the Meet-Date-Party team.`,
  },
];

async function main() {
  const apply = process.argv.includes("--apply");
  const db = new PrismaClient();
  try {
    const cities = await db.city.findMany({ where: { slug: { in: CITIES } }, select: { id: true, slug: true, name: true } });
    const missing = CITIES.filter((s) => !cities.some((c) => c.slug === s));
    if (missing.length) console.warn("Unknown city slugs (skipped):", missing.join(", "));
    let owner = await db.user.findUnique({ where: { username: OFFICIAL_USERNAME }, select: { id: true } });
    console.log(owner ? "System owner exists." : `System owner @${OFFICIAL_USERNAME} will be created.`);
    if (!owner && apply)
      owner = await db.user.create({
        data: { email: OFFICIAL_EMAIL, username: OFFICIAL_USERNAME, name: "Meet-Date-Party", role: "SUBSCRIBER", emailVerifiedAt: new Date(), ageConfirmedAt: new Date() },
        select: { id: true },
      });
    let created = 0,
      existing = 0;
    for (const city of cities.sort((a, b) => CITIES.indexOf(a.slug) - CITIES.indexOf(b.slug))) {
      const base = city.slug.replace(/-[a-z]{2}$/, "");
      for (const t of TEMPLATES) {
        const slug = `mdp-${base}-${t.key}`;
        const found = await db.community.findUnique({ where: { slug }, select: { id: true } });
        if (found) {
          existing++;
          continue;
        }
        created++;
        console.log(`${apply ? "create" : "would create"} ${slug}  "${t.name(city.name)}"`);
        if (apply && owner)
          await db.community.create({
            data: {
              slug,
              name: t.name(city.name),
              description: t.description(city.name),
              category: t.category,
              kind: "COMMUNITY",
              visibility: "PUBLIC",
              cityId: city.id,
              ownerId: owner.id,
              memberCount: 0,
            },
          });
      }
    }
    console.log(`${apply ? "Applied" : "Dry run"}: cities=${cities.length} ${apply ? "created" : "to create"}=${created} already=${existing}`);
  } finally {
    await db.$disconnect();
  }
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
