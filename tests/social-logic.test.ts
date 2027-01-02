import { describe, it, expect } from "vitest";
import {
  compatibility,
  rankByCompatibility,
  filterPeople,
  memberTransition,
  outingOver,
  outingStatusFor,
  storyActive,
  storyExpiry,
  canSeeCommunityContent,
  isCommunityAdmin,
  shouldNotify,
  MESSAGE_NOTIFY_WINDOW_MS,
} from "@/lib/discovery/social-logic";

const base = { interests: [], musicGenres: [], intents: [], homeCityId: null };

describe("compatibility scoring", () => {
  it("explains every point and caps at 100", () => {
    const me = { interests: ["Climbing", "wine", "startups"], musicGenres: ["techno", "house"], intents: ["EVENT_COMPANION", "FRIENDS"], homeCityId: "c1" };
    const other = { interests: ["climbing", "WINE"], musicGenres: ["techno"], intents: ["EVENT_COMPANION"], homeCityId: "c1" };
    const c = compatibility(me, other);
    expect(c.score).toBe(20 + 8 + 8 + 20);
    expect(c.reasons).toEqual(["Shared interests: Climbing, Wine", "Shared music: Techno", "Both looking for: someone to go out with", "Same home city"]);
    const many = Array.from({ length: 10 }, (_, i) => `i${i}`);
    const g = ["a", "b", "c", "d"];
    const full = compatibility({ interests: many, musicGenres: g, intents: ["X", "Y", "Z"], homeCityId: "c" }, { interests: many, musicGenres: g, intents: ["X", "Y", "Z"], homeCityId: "c" });
    expect(full.score).toBe(100);
  });
  it("scores zero with no reasons when nothing is shared, and ignores a missing city", () => {
    expect(compatibility(base, base)).toEqual({ score: 0, reasons: [] });
    expect(compatibility({ ...base, homeCityId: null }, { ...base, homeCityId: null }).score).toBe(0);
  });
  it("ranks by score descending", () => {
    const me = { ...base, interests: ["a", "b"] };
    const ranked = rankByCompatibility(me, [
      { id: "low", profile: { ...base, interests: ["a"] } },
      { id: "high", profile: { ...base, interests: ["a", "b"] } },
      { id: "none", profile: base },
    ]);
    expect(ranked.map((r) => r.id)).toEqual(["high", "low", "none"]);
  });
});

describe("block filtering", () => {
  it("removes self, blocked (either direction) and suspended users", () => {
    const people = [{ id: "me" }, { id: "blocked" }, { id: "susp", suspended: true }, { id: "ok" }];
    expect(filterPeople("me", new Set(["blocked"]), people).map((p) => p.id)).toEqual(["ok"]);
  });
});

describe("outing state machine", () => {
  const open = { outingStatus: "OPEN" as const, actorIsHost: false, actorIsMember: true };
  const host = { outingStatus: "OPEN" as const, actorIsHost: true, actorIsMember: false };
  it("request -> accepted by host -> leave", () => {
    expect(memberTransition(null, "request", open)).toBe("REQUESTED");
    expect(memberTransition("REQUESTED", "accept", host)).toBe("ACCEPTED");
    expect(memberTransition("ACCEPTED", "leave", open)).toBe("LEFT");
    expect(memberTransition("LEFT", "request", open)).toBe("REQUESTED");
  });
  it("invite -> invitee accepts; inviting a requester accepts them", () => {
    expect(memberTransition(null, "invite", host)).toBe("INVITED");
    expect(memberTransition("INVITED", "accept", open)).toBe("ACCEPTED");
    expect(memberTransition("REQUESTED", "invite", host)).toBe("ACCEPTED");
  });
  it("a host's decline stands; an invitee who declined can still ask later", () => {
    expect(memberTransition("REQUESTED", "decline", host)).toBe("DECLINED");
    expect(() => memberTransition("DECLINED", "request", open)).toThrow(/declined/);
    expect(memberTransition("DECLINED", "invite", host)).toBe("INVITED"); // the host may change their mind
    expect(memberTransition("INVITED", "decline", open)).toBe("LEFT");
    expect(memberTransition("LEFT", "request", open)).toBe("REQUESTED");
  });
  it("after an outing has happened nobody new can join, but people can still leave", () => {
    const over = { ...open, over: true };
    expect(() => memberTransition(null, "request", over)).toThrow(/already happened/);
    expect(() => memberTransition(null, "invite", { ...host, over: true })).toThrow(/already happened/);
    expect(() => memberTransition("INVITED", "accept", over)).toThrow(/already happened/);
    expect(memberTransition("ACCEPTED", "leave", over)).toBe("LEFT");
    const start = new Date("2027-01-02T20:00:00Z");
    expect(outingOver(start, start.getTime() + 5 * 3600_000)).toBe(false);
    expect(outingOver(start, start.getTime() + 7 * 3600_000)).toBe(true);
  });
  it("rejects illegal transitions", () => {
    expect(() => memberTransition("REQUESTED", "accept", open)).toThrow(); // a requester cannot accept themselves
    expect(() => memberTransition(null, "request", { ...open, outingStatus: "FULL" })).toThrow(/full/);
    expect(() => memberTransition(null, "request", { ...open, outingStatus: "CANCELED" })).toThrow(/no longer active/);
    expect(() => memberTransition("REMOVED", "request", open)).toThrow();
    expect(() => memberTransition(null, "invite", open)).toThrow(/host/);
    expect(() => memberTransition("REQUESTED", "accept", { ...host, outingStatus: "FULL" })).toThrow(/full/);
  });
  it("capacity: full at maxSize, reopens below it, cancel is sticky", () => {
    expect(outingStatusFor("OPEN", 3, 3)).toBe("FULL");
    expect(outingStatusFor("FULL", 2, 3)).toBe("OPEN");
    expect(outingStatusFor("CANCELED", 1, 3)).toBe("CANCELED");
  });
});

describe("stories", () => {
  it("expire 24 hours after creation", () => {
    const created = new Date("2026-12-01T10:00:00Z");
    const exp = storyExpiry(created);
    expect(exp.toISOString()).toBe("2026-12-02T10:00:00.000Z");
    expect(storyActive({ expiresAt: exp }, new Date("2026-12-02T09:59:59Z"))).toBe(true);
    expect(storyActive({ expiresAt: exp }, new Date("2026-12-02T10:00:00Z"))).toBe(false);
  });
});

describe("private community visibility", () => {
  const priv = { visibility: "PRIVATE", removed: false };
  it("hides private content from non-members, pending and banned users", () => {
    expect(canSeeCommunityContent(priv, null, false)).toBe(false);
    expect(canSeeCommunityContent(priv, { role: "MEMBER", status: "PENDING" }, false)).toBe(false);
    expect(canSeeCommunityContent(priv, { role: "MEMBER", status: "BANNED" }, false)).toBe(false);
    expect(canSeeCommunityContent(priv, { role: "MEMBER", status: "ACTIVE" }, false)).toBe(true);
    expect(canSeeCommunityContent(priv, null, true)).toBe(true);
  });
  it("public is open except to banned users; removed is admin-only", () => {
    expect(canSeeCommunityContent({ visibility: "PUBLIC", removed: false }, null, false)).toBe(true);
    expect(canSeeCommunityContent({ visibility: "PUBLIC", removed: false }, { role: "MEMBER", status: "BANNED" }, false)).toBe(false);
    expect(canSeeCommunityContent({ visibility: "PUBLIC", removed: true }, null, false)).toBe(false);
    expect(isCommunityAdmin({ role: "ADMIN", status: "ACTIVE" })).toBe(true);
    expect(isCommunityAdmin({ role: "ADMIN", status: "BANNED" })).toBe(false);
  });
});

describe("message notification throttle", () => {
  it("allows one per window", () => {
    const now = new Date();
    expect(shouldNotify(null, now)).toBe(true);
    expect(shouldNotify(new Date(now.getTime() - 60_000), now)).toBe(false);
    expect(shouldNotify(new Date(now.getTime() - MESSAGE_NOTIFY_WINDOW_MS), now)).toBe(true);
  });
});
