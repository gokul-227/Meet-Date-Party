// Official "Meet-Date-Party" starter communities: owned by one system account (no real person, never signs in).
// Seeded by scripts/seed-starter-communities.ts. Client-safe (no database).
export const OFFICIAL_USERNAME = "meetdateparty";
export const OFFICIAL_EMAIL = "official@meet-date-party.com";

export const isOfficial = (owner?: { username?: string | null } | null) => owner?.username === OFFICIAL_USERNAME;

/** Member counts below this are hidden ("New community") so fresh groups do not look empty. */
export const MEMBER_COUNT_MIN = 3;
export const memberText = (n: number) => (n < MEMBER_COUNT_MIN ? "New community" : `${n} member${n === 1 ? "" : "s"}`);
/** The "Official" badge is earned: a seeded starter community shows it only once it has MEMBER_COUNT_MIN members. */
export const showOfficialBadge = (c: { owner?: { username?: string | null } | null; memberCount: number }) =>
  isOfficial(c.owner) && c.memberCount >= MEMBER_COUNT_MIN;
/** Lists lead with communities that have members or something coming up; the rest sit behind "Show all". */
export const isActiveCommunity = (c: { memberCount: number; upcomingEvents?: number }) =>
  c.memberCount >= MEMBER_COUNT_MIN || (c.upcomingEvents ?? 0) > 0;
