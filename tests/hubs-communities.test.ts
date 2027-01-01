import { describe, expect, it } from "vitest";
import {
  HUB_COMMUNITIES_PAGE_SIZE,
  communityInitials,
  filterVisibleCommunities,
  honestMemberCountText,
  hubLabel,
  isEmptyPlaceholderCommunity,
  isPlaceholderCommunityName,
  paginateCommunities,
  sortCommunitiesForHub,
  type HubCommunity,
} from "@/lib/hubs/communities-logic";

const comm = (over: Partial<HubCommunity>): HubCommunity => ({
  id: "c1",
  slug: "berlin-techno",
  name: "Berlin Techno Crew",
  description: "Weekly warehouse nights and club outings.",
  category: "NIGHTLIFE",
  kind: "COMMUNITY",
  visibility: "PUBLIC",
  memberCount: 12,
  createdAt: "2026-10-01T10:00:00.000Z",
  city: { slug: "berlin-de", name: "Berlin" },
  owner: { id: "u1", name: "Ada", username: "ada", avatarId: null },
  ...over,
});

describe("communities hub logic", () => {
  it("detects placeholder names without flagging real names", () => {
    expect(isPlaceholderCommunityName("New community")).toBe(true);
    expect(isPlaceholderCommunityName("new community 2")).toBe(true);
    expect(isPlaceholderCommunityName("Untitled")).toBe(true);
    expect(isPlaceholderCommunityName("Test community")).toBe(true);
    expect(isPlaceholderCommunityName("ab")).toBe(true);
    expect(isPlaceholderCommunityName("New in Berlin")).toBe(false);
    expect(isPlaceholderCommunityName("Berlin Techno Crew")).toBe(false);
  });

  it("identifies placeholders but keeps real zero-member starter communities", () => {
    expect(isEmptyPlaceholderCommunity({ name: "Berlin Nightlife", memberCount: 0 })).toBe(false);
    expect(isEmptyPlaceholderCommunity({ name: "New community", memberCount: 1 })).toBe(true);
    expect(isEmptyPlaceholderCommunity({ name: "Berlin Nightlife", memberCount: 1 })).toBe(false);
    expect(isEmptyPlaceholderCommunity({ name: "New community", memberCount: 4 })).toBe(false);
  });

  it("hides empty placeholders publicly while keeping them visible to their owner", () => {
    const items = [
      comm({ id: "real", name: "Berlin Jazz", memberCount: 8, owner: { id: "u1", name: "A", username: "a", avatarId: null } }),
      comm({ id: "starter", name: "Berlin Nightlife", memberCount: 0, owner: { id: "sys", name: "MDP", username: "meetdateparty", avatarId: null } }),
      comm({ id: "draft", name: "New community", memberCount: 1, owner: { id: "u2", name: "B", username: "b", avatarId: null } }),
    ];

    expect(filterVisibleCommunities(items, null).map((c) => c.id)).toEqual(["real", "starter"]);
    expect(filterVisibleCommunities(items, "u1").map((c) => c.id)).toEqual(["real", "starter"]);

    const asOwner = filterVisibleCommunities(items, "u2");
    expect(asOwner.map((c) => ({ id: c.id, ownerOnly: c.ownerOnly }))).toEqual([
      { id: "real", ownerOnly: false },
      { id: "starter", ownerOnly: false },
      { id: "draft", ownerOnly: true },
    ]);
  });

  it("ranks real active communities first, prefers visitor city, and puts owner-only drafts last", () => {
    const items = [
      comm({ id: "owner-empty", name: "New community", memberCount: 1, city: { slug: "berlin-de", name: "Berlin" } }),
      comm({ id: "solo-local", name: "Solo Berlin Group", memberCount: 1, city: { slug: "berlin-de", name: "Berlin" } }),
      comm({ id: "big-away", name: "Paris Runners", memberCount: 50, city: { slug: "paris-fr", name: "Paris" } }),
      comm({ id: "local", name: "Berlin Runners", memberCount: 10, city: { slug: "berlin-de", name: "Berlin" } }),
      comm({ id: "away-small", name: "Paris Jazz", memberCount: 5, city: { slug: "paris-fr", name: "Paris" } }),
    ];
    const sorted = sortCommunitiesForHub(items, "berlin-de");
    expect(sorted.map((c) => c.id)).toEqual(["local", "big-away", "away-small", "solo-local", "owner-empty"]);
  });

  it("caps the first page to 12 items and computes accurate pagination metadata", () => {
    expect(HUB_COMMUNITIES_PAGE_SIZE).toBe(12);
    const items = Array.from({ length: 30 }, (_, i) => i + 1);

    const p1 = paginateCommunities(items, 0);
    expect(p1.items).toHaveLength(12);
    expect(p1.items[0]).toBe(1);
    expect(p1.total).toBe(30);
    expect(p1.hasMore).toBe(true);
    expect(p1.nextOffset).toBe(12);

    const p2 = paginateCommunities(items, p1.nextOffset);
    expect(p2.items).toHaveLength(12);
    expect(p2.items[0]).toBe(13);
    expect(p2.hasMore).toBe(true);
    expect(p2.nextOffset).toBe(24);

    const p3 = paginateCommunities(items, p2.nextOffset);
    expect(p3.items).toHaveLength(6);
    expect(p3.hasMore).toBe(false);
    expect(p3.nextOffset).toBe(30);
  });

  it("formats honest member counts, labels and initials", () => {
    expect(honestMemberCountText(0)).toBe("New community");
    expect(honestMemberCountText(2)).toBe("New community");
    expect(honestMemberCountText(3)).toBe("3 members");
    expect(honestMemberCountText(42)).toBe("42 members");

    expect(hubLabel("NIGHTLIFE")).toBe("Nightlife");
    expect(hubLabel("ARTS_AND_CULTURE")).toBe("Arts and culture");
    expect(hubLabel("AI")).toBe("AI");

    expect(communityInitials("Berlin Jazz")).toBe("BJ");
    expect(communityInitials("Runners")).toBe("RU");
    expect(communityInitials("")).toBe("CO");
  });
});

import { isActiveCommunity, showOfficialBadge } from "@/lib/official";
describe("quiet and seeded communities", () => {
  const official = { username: "meetdateparty" };
  it("shows the Official badge on a seeded community only once it has three members", () => {
    expect(showOfficialBadge({ owner: official, memberCount: 0 })).toBe(false);
    expect(showOfficialBadge({ owner: official, memberCount: 2 })).toBe(false);
    expect(showOfficialBadge({ owner: official, memberCount: 3 })).toBe(true);
    expect(showOfficialBadge({ owner: { username: "someone" }, memberCount: 30 })).toBe(false);
  });
  it("puts communities with members or upcoming events ahead of quiet ones", () => {
    expect(isActiveCommunity({ memberCount: 2 })).toBe(false);
    expect(isActiveCommunity({ memberCount: 2, upcomingEvents: 1 })).toBe(true);
    const sorted = sortCommunitiesForHub([
      comm({ id: "quiet", name: "Berlin Readers", memberCount: 2 }),
      comm({ id: "events", name: "Berlin Hikers", memberCount: 1, upcomingEvents: 2 }),
      comm({ id: "members", name: "Berlin Runners", memberCount: 4 }),
    ]);
    expect(sorted.map((c) => c.id)).toEqual(["members", "events", "quiet"]);
  });
});
