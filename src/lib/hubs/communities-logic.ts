// Client-safe ranking, filtering and formatting helpers for the /communities hub.
import { MEMBER_COUNT_MIN, isActiveCommunity, memberText } from "@/lib/official";

export const HUB_COMMUNITIES_PAGE_SIZE = 12;

export const COMMUNITY_KINDS = ["GROUP", "COMMUNITY", "PROFESSIONAL"] as const;

export type HubCommunity = {
  id: string;
  slug: string;
  name: string;
  description: string;
  category: string;
  kind: string;
  visibility: string;
  memberCount: number;
  /** Upcoming public events of the community. */
  upcomingEvents?: number;
  createdAt: string;
  city: { slug: string; name: string } | null;
  owner: { id: string; name: string; username: string; avatarId: string | null };
  myRole?: string | null;
  myStatus?: string | null;
  /** True when the row is hidden from the public list but shown because the viewer owns it. */
  ownerOnly?: boolean;
};

export type HubCommunitiesPage = {
  items: HubCommunity[];
  total: number;
  hasMore: boolean;
  nextOffset: number;
};

const PLACEHOLDER_NAME_RE =
  /^(new community|untitled( community)?|test( community)?|sample( community)?|my community|placeholder( community)?|community \d+)(\s*\d+)?$/i;

/** Returns true when a community name is missing, too short or an obvious placeholder. */
export function isPlaceholderCommunityName(name: string | null | undefined): boolean {
  const clean = (name ?? "").trim();
  if (clean.length < 3) return true;
  return PLACEHOLDER_NAME_RE.test(clean);
}

/**
 * True when a community should be hidden from the public /communities list: an obvious placeholder
 * name with at most 1 member (the creator). Real communities with no members yet (such as the official
 * starter communities) stay visible, ranked after active ones.
 * Owners can still see and open their own communities.
 */
export function isEmptyPlaceholderCommunity(c: Pick<HubCommunity, "name" | "memberCount">): boolean {
  const count = Number.isFinite(c.memberCount) ? c.memberCount : 0;
  return isPlaceholderCommunityName(c.name) && count <= 1;
}

/** Quality tier for ordering: real names with members or upcoming events first, other real names next, owner-only last. */
export function communityRankTier(c: Pick<HubCommunity, "name" | "memberCount" | "upcomingEvents">): 0 | 1 | 2 {
  if (isEmptyPlaceholderCommunity(c)) return 2;
  if (!isPlaceholderCommunityName(c.name) && isActiveCommunity(c)) return 0;
  return 1;
}

/**
 * Filters communities for hub visibility:
 * hides empty placeholders from the public list while keeping them accessible to their owner.
 */
export function filterVisibleCommunities<T extends Pick<HubCommunity, "name" | "memberCount"> & { owner: { id: string } }>(
  items: readonly T[],
  viewerId: string | null,
): Array<T & { ownerOnly: boolean }> {
  const out: Array<T & { ownerOnly: boolean }> = [];
  for (const item of items) {
    const empty = isEmptyPlaceholderCommunity(item);
    if (empty && (!viewerId || item.owner.id !== viewerId)) continue;
    out.push({ ...item, ownerOnly: empty });
  }
  return out;
}

/**
 * Deterministic ordering:
 * 1. Quality tier (real names + members first, owner-only empty placeholders last)
 * 2. Visitor's city preferred within the same tier when known
 * 3. Member count descending
 * 4. Created date descending
 * 5. Name ascending
 */
export function sortCommunitiesForHub<
  T extends Pick<HubCommunity, "name" | "memberCount" | "upcomingEvents" | "createdAt"> & { city: { slug: string } | null },
>(items: readonly T[], preferredCitySlug?: string | null): T[] {
  const pref = preferredCitySlug?.trim() || "";
  return [...items].sort((a, b) => {
    const tierDiff = communityRankTier(a) - communityRankTier(b);
    if (tierDiff !== 0) return tierDiff;
    if (pref) {
      const aLocal = a.city?.slug === pref ? 1 : 0;
      const bLocal = b.city?.slug === pref ? 1 : 0;
      if (aLocal !== bLocal) return bLocal - aLocal;
    }
    if (a.memberCount !== b.memberCount) return b.memberCount - a.memberCount;
    const aTime = Date.parse(a.createdAt) || 0;
    const bTime = Date.parse(b.createdAt) || 0;
    if (aTime !== bTime) return bTime - aTime;
    return a.name.localeCompare(b.name);
  });
}

/** Slices a sorted list for offset/limit pagination with accurate remaining metadata. */
export function paginateCommunities<T>(
  items: readonly T[],
  offset = 0,
  limit = HUB_COMMUNITIES_PAGE_SIZE,
): { items: T[]; total: number; hasMore: boolean; nextOffset: number } {
  const safeLimit = Math.min(Math.max(Math.floor(limit) || HUB_COMMUNITIES_PAGE_SIZE, 1), 48);
  const safeOffset = Math.max(Math.floor(offset) || 0, 0);
  const slice = items.slice(safeOffset, safeOffset + safeLimit);
  const nextOffset = safeOffset + slice.length;
  return {
    items: slice,
    total: items.length,
    hasMore: nextOffset < items.length,
    nextOffset,
  };
}

/** Honest member count label (never hides small counts behind "New community"). */
export function honestMemberCountText(count: number): string {
  const n = Number.isFinite(count) && count > 0 ? Math.floor(count) : 0;
  if (n < MEMBER_COUNT_MIN) return memberText(n);
  return `${new Intl.NumberFormat("en").format(n)} members`;
}

/** Sentence-case formatter for category/kind enums (keeps AI/DIY etc. uppercase). */
export function hubLabel(value: string): string {
  const ACRONYMS = new Set(["AI", "DJ", "DIY", "FAQ", "ID", "LGBTQ", "VIP"]);
  const words = value.trim().split(/[_-\s]+/).filter(Boolean);
  return words
    .map((w, i) => {
      const upper = w.toUpperCase();
      if (ACRONYMS.has(upper)) return upper;
      const lower = w.toLowerCase();
      return i === 0 ? lower.charAt(0).toUpperCase() + lower.slice(1) : lower;
    })
    .join(" ");
}

/** Two-letter avatar initials for a community card. */
export function communityInitials(name: string | null | undefined): string {
  const clean = (name ?? "").trim();
  if (!clean) return "CO";
  const parts = clean
    .split(/[\s\-–—/]+/)
    .map((p) => p.replace(/^[^\p{L}\p{N}]+/u, ""))
    .filter(Boolean);
  if (parts.length >= 2) {
    return (Array.from(parts[0])[0] + Array.from(parts[1])[0]).toUpperCase();
  }
  return Array.from(parts[0] ?? clean).slice(0, 2).join("").toUpperCase() || "CO";
}
