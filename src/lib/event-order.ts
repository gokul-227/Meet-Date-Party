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
// What starts today or later comes first. Something that opened days ago and is still on (an exhibition, a children's
// show over the holidays) follows with the long-running events, so a list never opens with last month's date.
const DAY = 86_400_000;
const tiersAt = (now: Date): Prisma.EventWhereInput[] => {
  const since = new Date(Math.floor(now.getTime() / DAY) * DAY - DAY);
  return [
    ...[{ ...first, NOT: last }, { NOT: [first, last] }, last].map(filter => ({
      AND: [filter, { schedule: { longRunning: false }, startsAt: { gte: since } }],
    })),
    { OR: [{ schedule: { longRunning: true } }, { startsAt: { lt: since } }] },
  ];
};
/** Sources list one event several times; within one answer the same title, time and place is shown once. */
const sameEvent = (row: object) => {
  const e = row as { title?: string; startsAt: Date; venueName?: string; cityId?: string };
  return e.title ? [e.title.trim().toLowerCase(), e.startsAt.getTime(), e.venueName ?? "", e.cityId ?? ""].join("|") : null;
};

// Each query keeps the existing startsAt/id ordering. Only the starting tier inherits the cursor.
export async function rankedEvents<T extends { startsAt: Date; id: string }>(
  limit: number, cursor: string | undefined,
  fetchRows: (filter: Prisma.EventWhereInput, take: number, tier: number) => Promise<T[]>,
  now = new Date(),
) {
  const tiers = tiersAt(now);
  const shown = new Set<string>();
  let tail: T | undefined;
  const match = /^([0123]):(.+)$/.exec(cursor ?? "");
  const after = decodeDateCursor(match?.[2]);
  const start = after && match ? Number(match[1]) : 0;
  const items: T[] = [];
  let lastTier = start;
  for (let i = start; i < tiers.length; i++) {
    let from = i === start ? after : null;
    for (;;) {
      const filter = from ? { AND: [tiers[i], { OR: [
        { startsAt: { gt: from.startsAt } }, { startsAt: from.startsAt, id: { gt: from.id } },
      ] }] } : tiers[i];
      const take = limit + 1 - items.length;
      const rows = await fetchRows(filter, take, i);
      const before = items.length;
      for (const row of rows) {
        if (items.length === limit) {
          return { items, nextCursor: lastTier + ":" + encodeDateCursor(tail!.startsAt, tail!.id) };
        }
        const same = sameEvent(row);
        if (!same || !shown.has(same)) items.push(row);
        if (same) shown.add(same);
        tail = row;
        lastTier = i;
      }
      // A full answer with repeats in it: the rest of this tier is still waiting behind them.
      if (rows.length < take || items.length - before === rows.length) break;
      from = tail!;
    }
  }
  return { items, nextCursor: null };
}
