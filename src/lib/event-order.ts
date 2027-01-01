import type { Prisma } from "@prisma/client";
import { decodeDateCursor, encodeDateCursor } from "./discovery/events-dates";

export const serviceWords = [
  "senior", "ältere menschen", "rentner", "bibliothek", "bücherei", "beratung", "bürgeramt", "bürgerservice", "sprechstunde",
  "elderly", "older adults", "pensioner", "library", "advice", "civic services", "citizen services",
];
const last: Prisma.EventWhereInput = {
  OR: [
    { category: { in: ["family", "college"] } },
    ...serviceWords.flatMap(contains => {
      const match = { contains, mode: "insensitive" as const };
      return [{ title: match }, { venueName: match }, { venue: { is: { name: match } } }];
    }),
  ],
};
const first = { category: { in: ["nightlife", "techno", "dj-night", "concert", "festival", "cultural-festival", "social", "singles", "speed-dating", "food-drink", "lgbtq", "film", "theatre", "comedy"] } };
const tiers: Prisma.EventWhereInput[] = [
  ...[{ ...first, NOT: last }, { NOT: [first, last] }, last].map(filter => ({
    AND: [filter, { schedule: { longRunning: false } }],
  })),
  { schedule: { longRunning: true } },
];

// Each query keeps the existing startsAt/id ordering. Only the starting tier inherits the cursor.
export async function rankedEvents<T extends { startsAt: Date; id: string }>(
  limit: number, cursor: string | undefined,
  fetchRows: (filter: Prisma.EventWhereInput, take: number, tier: number) => Promise<T[]>,
) {
  const match = /^([0123]):(.+)$/.exec(cursor ?? "");
  const after = decodeDateCursor(match?.[2]);
  const start = after && match ? Number(match[1]) : 0;
  const items: T[] = [];
  let lastTier = start;
  for (let i = start; i < tiers.length; i++) {
    const filter = i === start && after ? { AND: [tiers[i], { OR: [
      { startsAt: { gt: after.startsAt } }, { startsAt: after.startsAt, id: { gt: after.id } },
    ] }] } : tiers[i];
    for (const row of await fetchRows(filter, limit + 1 - items.length, i)) {
      if (items.length === limit) {
        const tail = items[limit - 1];
        return { items, nextCursor: lastTier + ":" + encodeDateCursor(tail.startsAt, tail.id) };
      }
      items.push(row);
      lastTier = i;
    }
  }
  return { items, nextCursor: null };
}
