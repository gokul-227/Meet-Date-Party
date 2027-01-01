// Server data loader for /communities.
// Filters out empty placeholder communities from the public list while keeping them visible to their owner,
// ranks real names + members first, prefers the visitor's city when known, and paginates (default 12 per page).
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { COMMUNITY_CATEGORIES } from "@/lib/discovery/taxonomy";
import {
  COMMUNITY_KINDS,
  HUB_COMMUNITIES_PAGE_SIZE,
  filterVisibleCommunities,
  paginateCommunities,
  sortCommunitiesForHub,
  type HubCommunitiesPage,
  type HubCommunity,
} from "./communities-logic";

/** Public events of a community that have not ended (counted for ordering, never shown as a number). */
export const upcomingCommunityEvent = (now = new Date()): Prisma.EventWhereInput => ({
  status: "PUBLISHED",
  visibility: "PUBLIC",
  schedule: { effectiveEnd: { gt: now } },
});

export type HubCommunitiesQuery = {
  viewerId: string | null;
  citySlug?: string | null;
  preferredCitySlug?: string | null;
  category?: string | null;
  kind?: string | null;
  search?: string | null;
  offset?: number;
  limit?: number;
};

export async function loadHubCommunities(query: HubCommunitiesQuery): Promise<HubCommunitiesPage> {
  const and: Prisma.CommunityWhereInput[] = [{ removed: false }];
  // Placeholder drafts are filtered after loading (owners keep seeing their own); banned members never see a community.
  if (query.viewerId) and.push({ members: { none: { userId: query.viewerId, status: "BANNED" } } });

  const citySlug = query.citySlug?.trim();
  if (citySlug && /^[a-z0-9-]{1,120}$/.test(citySlug)) {
    and.push({ city: { slug: citySlug } });
  }
  const category = query.category?.trim().toUpperCase();
  if (category && (COMMUNITY_CATEGORIES as readonly string[]).includes(category)) {
    and.push({ category });
  }
  const kind = query.kind?.trim().toUpperCase();
  if (kind && (COMMUNITY_KINDS as readonly string[]).includes(kind)) {
    and.push({ kind });
  }
  const search = query.search?.trim().slice(0, 80);
  if (search) {
    and.push({
      OR: [
        { name: { contains: search, mode: "insensitive" } },
        { description: { contains: search, mode: "insensitive" } },
      ],
    });
  }

  const where: Prisma.CommunityWhereInput = { AND: and };

  // Pull candidate matching rows so placeholder filtering and visitor-city preference happen accurately before paging.
  const rows = await db.community.findMany({
    where,
    include: {
      city: { select: { slug: true, name: true } },
      owner: { select: { id: true, name: true, username: true, avatarId: true } },
      _count: { select: { events: { where: upcomingCommunityEvent() } } },
      ...(query.viewerId
        ? {
            members: {
              where: { userId: query.viewerId },
              select: { role: true, status: true },
              take: 1,
            },
          }
        : {}),
    },
    orderBy: [{ memberCount: "desc" }, { createdAt: "desc" }],
    take: 500,
  });

  const mapped: HubCommunity[] = rows.map((r) => {
    const mine = "members" in r && Array.isArray(r.members) ? r.members[0] : undefined;
    return {
      id: r.id,
      slug: r.slug,
      name: r.name,
      description: r.description,
      category: r.category,
      kind: r.kind,
      visibility: r.visibility,
      memberCount: r.memberCount,
      upcomingEvents: r._count.events,
      createdAt: r.createdAt.toISOString(),
      city: r.city,
      owner: r.owner,
      myRole: mine?.role ?? null,
      myStatus: mine?.status ?? null,
    };
  });

  const visible = filterVisibleCommunities(mapped, query.viewerId);
  const sorted = sortCommunitiesForHub(visible, query.preferredCitySlug ?? citySlug ?? null);
  return paginateCommunities(sorted, query.offset ?? 0, query.limit ?? HUB_COMMUNITIES_PAGE_SIZE);
}
