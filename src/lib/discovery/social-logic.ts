// Pure social logic (no database access) so it can be unit-tested directly.
// Compatibility scoring, the outing membership state machine and story expiry rules.

import { intentLabel, interestLabel, readable } from "./taxonomy";

export const REACTION_KINDS = ["LIKE", "LOVE", "HAHA", "WOW", "SAD", "ANGRY"] as const;
export type ReactionKind = (typeof REACTION_KINDS)[number];
export const STORY_TTL_MS = 24 * 60 * 60 * 1000;
export const OUTING_KINDS = ["EVENT_COMPANION", "GROUP_OUTING", "DATE", "SOCIAL", "NETWORKING", "TRAVEL"] as const;

export type CompatProfile = {
  interests: string[];
  musicGenres: string[];
  intents: string[];
  homeCityId: string | null;
};
export type Compat = { score: number; reasons: string[] };

const norm = (xs: string[]) => new Set(xs.map((x) => x.trim().toLowerCase()).filter(Boolean));
const overlap = (a: string[], b: string[]) => {
  const bs = norm(b);
  return [...norm(a)].filter((x) => bs.has(x));
};

/**
 * Transparent compatibility score (0-100). Every point is explained in `reasons`.
 * Weights: shared interests 10 each (max 40), shared genres 8 each (max 24), shared intents 8 each (max 16),
 * same home city 20. Location is never used beyond city equality.
 */
export function compatibility(me: CompatProfile, other: CompatProfile): Compat {
  const reasons: string[] = [];
  let score = 0;
  const interests = overlap(me.interests, other.interests);
  if (interests.length) {
    score += Math.min(40, interests.length * 10);
    reasons.push(`Shared interests: ${interests.slice(0, 4).map(interestLabel).join(", ")}`);
  }
  const genres = overlap(me.musicGenres, other.musicGenres);
  if (genres.length) {
    score += Math.min(24, genres.length * 8);
    reasons.push(`Shared music: ${genres.slice(0, 4).map(readable).join(", ")}`);
  }
  const intents = overlap(me.intents, other.intents);
  if (intents.length) {
    score += Math.min(16, intents.length * 8);
    reasons.push(`Both looking for: ${intents.map((i) => intentLabel(i).toLowerCase()).join(", ")}`);
  }
  if (me.homeCityId && me.homeCityId === other.homeCityId) {
    score += 20;
    reasons.push("Same home city");
  }
  return { score: Math.min(100, score), reasons };
}

export function rankByCompatibility<T extends { profile: CompatProfile }>(me: CompatProfile, people: T[]) {
  return people
    .map((p) => ({ ...p, compat: compatibility(me, p.profile) }))
    .sort((a, b) => b.compat.score - a.compat.score);
}

/** Removes blocked users (either direction), the viewer and suspended users. */
export function filterPeople<T extends { id: string; suspended?: boolean }>(viewerId: string | null, blocked: Set<string>, people: T[]) {
  return people.filter((p) => p.id !== viewerId && !blocked.has(p.id) && !p.suspended);
}

// ── Outing state machine ──
export type OutingStatus = "OPEN" | "FULL" | "CLOSED" | "CANCELED";
export type MemberStatus = "REQUESTED" | "INVITED" | "ACCEPTED" | "DECLINED" | "LEFT" | "REMOVED";
export type MemberAction = "request" | "invite" | "accept" | "decline" | "leave" | "remove";

/** An outing counts as over six hours after it starts (a night out runs on). */
export const OUTING_OVER_AFTER_MS = 6 * 60 * 60 * 1000;
export const outingOver = (startsAt: Date | string, now = Date.now()) => new Date(startsAt).getTime() + OUTING_OVER_AFTER_MS < now;

/** Group size counts the host plus ACCEPTED members. */
export function outingStatusFor(current: OutingStatus, acceptedIncludingHost: number, maxSize: number): OutingStatus {
  if (current === "CANCELED" || current === "CLOSED") return current;
  return acceptedIncludingHost >= maxSize ? "FULL" : "OPEN";
}

/** Returns the next member status, or throws a readable error for an illegal transition. */
export function memberTransition(
  from: MemberStatus | null,
  action: MemberAction,
  ctx: { outingStatus: OutingStatus; actorIsHost: boolean; actorIsMember: boolean; over?: boolean },
): MemberStatus {
  const live = ctx.outingStatus === "OPEN" || ctx.outingStatus === "FULL";
  if (!live) throw new Error("This outing is no longer active.");
  if (ctx.over && action !== "leave" && action !== "remove") throw new Error("This outing has already happened.");
  switch (action) {
    case "request":
      if (!ctx.actorIsMember) throw new Error("Not allowed.");
      if (ctx.outingStatus === "FULL") throw new Error("This outing is full.");
      if (from === "ACCEPTED" || from === "REQUESTED") throw new Error("You already requested or joined.");
      if (from === "REMOVED") throw new Error("The host removed you from this outing.");
      // The host's "no" stands: asking again and again would be harassment. The host can still invite them.
      if (from === "DECLINED" && !ctx.actorIsHost) throw new Error("The host declined your request for this outing.");
      if (from === "INVITED") return "ACCEPTED"; // requesting while invited = accepting the invite
      return "REQUESTED";
    case "invite":
      if (!ctx.actorIsHost) throw new Error("Only the host can invite.");
      if (from === "ACCEPTED" || from === "INVITED") throw new Error("Already invited or a member.");
      if (from === "REQUESTED") return "ACCEPTED"; // inviting someone who asked = accepting them
      return "INVITED";
    case "accept":
      // Host accepts a REQUESTED member, or the invitee accepts an INVITED membership.
      if (ctx.outingStatus === "FULL") throw new Error("This outing is full.");
      if (ctx.actorIsHost && from === "REQUESTED") return "ACCEPTED";
      if (ctx.actorIsMember && from === "INVITED") return "ACCEPTED";
      throw new Error("Nothing to accept.");
    case "decline":
      if (ctx.actorIsHost && from === "REQUESTED") return "DECLINED";
      // An invitee who says no can still ask to join later; DECLINED is reserved for the host's decision.
      if (ctx.actorIsMember && from === "INVITED") return "LEFT";
      throw new Error("Nothing to decline.");
    case "leave":
      if (!ctx.actorIsMember || !from || !["ACCEPTED", "REQUESTED", "INVITED"].includes(from)) throw new Error("You are not in this outing.");
      return "LEFT";
    case "remove":
      if (!ctx.actorIsHost || from !== "ACCEPTED") throw new Error("Only the host can remove accepted members.");
      return "REMOVED";
  }
}

// ── Stories ──
export const storyExpiry = (createdAt: Date) => new Date(createdAt.getTime() + STORY_TTL_MS);
export const storyActive = (s: { expiresAt: Date }, now = new Date()) => s.expiresAt.getTime() > now.getTime();

// ── Communities ──
export type CommunityAccess = { visibility: string; removed: boolean };
export type Membership = { role: string; status: string } | null;
/** PRIVATE community content (posts, members, chat) is for ACTIVE members and admins only. */
export function canSeeCommunityContent(c: CommunityAccess, m: Membership, isAdmin: boolean) {
  if (isAdmin) return true;
  if (c.removed) return false;
  if (m?.status === "BANNED") return false;
  if (c.visibility === "PUBLIC") return true;
  return m?.status === "ACTIVE";
}
export const isCommunityAdmin = (m: Membership) => m?.status === "ACTIVE" && (m.role === "OWNER" || m.role === "ADMIN");

/** Message-notification throttle: one notification per conversation per window. */
export const MESSAGE_NOTIFY_WINDOW_MS = 5 * 60 * 1000;
export function shouldNotify(lastNotifiedAt: Date | null, now = new Date()) {
  return !lastNotifiedAt || now.getTime() - lastNotifiedAt.getTime() >= MESSAGE_NOTIFY_WINDOW_MS;
}
