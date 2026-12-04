// Pure dating rules (Phase 9): intentions, prompts, message-first, match expiry,
// distance privacy and report categories. Kept free of I/O so they are unit-tested.
import { z } from "zod";

export const INTENTIONS = [
  "long_term",
  "long_term_open_short",
  "short_term_fun",
  "new_friends",
  "figuring_it_out",
  "event_companion",
] as const;
export type Intention = (typeof INTENTIONS)[number];
export const intentionSchema = z.enum(INTENTIONS);

// Symmetric compatibility (exact match is handled separately).
const COMPATIBLE: Record<Intention, Intention[]> = {
  long_term: ["long_term_open_short", "figuring_it_out"],
  long_term_open_short: ["long_term", "short_term_fun", "figuring_it_out"],
  short_term_fun: ["long_term_open_short", "figuring_it_out"],
  new_friends: ["event_companion", "figuring_it_out"],
  event_companion: ["new_friends", "figuring_it_out"],
  figuring_it_out: [
    "long_term",
    "long_term_open_short",
    "short_term_fun",
    "new_friends",
    "event_companion",
  ],
};

/** 0 = exact match, 1 = compatible (or either side unset), 2 = incompatible. */
export function intentRank(
  mine: Intention | null | undefined,
  theirs: Intention | null | undefined,
): 0 | 1 | 2 {
  if (!mine || !theirs) return 1;
  if (mine === theirs) return 0;
  return COMPATIBLE[mine].includes(theirs) ? 1 : 2;
}

/**
 * Orders candidate ids by intent compatibility, keeping the original order as a
 * stable tie-break. Incompatible candidates are only removed when the viewer
 * opted into "only show matching intentions". A non-empty `wanted` list
 * restricts candidates to those intentions.
 */
export function rankByIntent<T extends { id: string; intention: Intention | null }>(
  mine: Intention | null,
  candidates: T[],
  opts: { onlyMatching?: boolean; wanted?: Intention[] } = {},
): T[] {
  return candidates
    .map((c, i) => ({ c, i, r: intentRank(mine, c.intention) }))
    .filter(
      (x) =>
        !(opts.onlyMatching && (x.r === 2 || (!x.c.intention && !!mine))) &&
        !(opts.wanted?.length && !(x.c.intention && opts.wanted.includes(x.c.intention))),
    )
    .sort((a, b) => a.r - b.r || a.i - b.i)
    .map((x) => x.c);
}

export const PROMPTS: Record<string, string> = {
  simple_pleasures: "My simplest pleasures",
  green_flags: "Green flags I look for",
  typical_sunday: "A typical Sunday",
  best_travel: "The best trip I've taken",
  together_we: "Together we could",
  unusual_skill: "My most unusual skill",
  dating_me: "Dating me is like",
  first_date: "My ideal first date",
  looking_for: "I'm looking for",
  fun_fact: "A fun fact about me",
  hot_take: "My hottest take",
  comfort_food: "My go-to comfort food",
};
export const promptsSchema = z
  .array(
    z
      .object({
        id: z.string().refine((x) => x in PROMPTS, "Unknown prompt"),
        answer: z.string().trim().min(1).max(300),
      })
      .strict(),
  )
  .max(3, "Choose up to three prompts")
  .refine(
    (a) => new Set(a.map((p) => p.id)).size === a.length,
    "Each prompt can only be used once",
  );

export const GENDER_IDENTITIES = [
  "Woman",
  "Man",
  "Non-binary",
  "Trans woman",
  "Trans man",
  "Genderqueer",
  "Genderfluid",
  "Agender",
  "Two-Spirit",
];
export const ORIENTATIONS = [
  "Straight",
  "Gay",
  "Lesbian",
  "Bisexual",
  "Pansexual",
  "Queer",
  "Asexual",
  "Demisexual",
  "Questioning",
];

export const REPORT_CATEGORIES = [
  "fake_profile",
  "harassment",
  "inappropriate_content",
  "scam_or_spam",
  "underage",
  "safety_concern",
  "hate_speech",
  "other",
] as const;

/**
 * Coarse, city-level distance. Exact kilometres are never returned: values are
 * bucketed to 5 km (under 5 km reports 5) so coordinates cannot be trilaterated
 * from repeated readings.
 */
export function coarseDistance(km: number | null): number | null {
  if (km === null || !Number.isFinite(km)) return null;
  return Math.max(5, Math.round(km / 5) * 5);
}

/**
 * Bumble-like opening rule. The rule only applies when BOTH people enabled
 * "I message first"; then the person who liked first opens. Otherwise either
 * person may message. Once any message exists, both may message.
 */
export function canSendMessage(args: {
  sender: string;
  firstLiker: string | null;
  senderMessageFirst: boolean;
  peerMessageFirst: boolean;
  messageCount: number;
}): boolean {
  if (args.messageCount > 0) return true;
  if (!(args.senderMessageFirst && args.peerMessageFirst)) return true;
  return !args.firstLiker || args.firstLiker === args.sender;
}

export const MATCH_TTL_HOURS = 72;
export type MatchState = "active" | "pending" | "expired";
/** Lazily computed match state; no cron is needed. */
export function matchState(
  m: { expires_at: Date | string | null },
  messageCount: number,
  now = new Date(),
): MatchState {
  if (messageCount > 0) return "active";
  if (!m.expires_at) return "active"; // legacy matches never expire
  return new Date(m.expires_at).getTime() <= now.getTime() ? "expired" : "pending";
}
export function canExtend(
  m: { expires_at: Date | string | null; extended: boolean },
  messageCount: number,
  now = new Date(),
): boolean {
  return !m.extended && matchState(m, messageCount, now) === "pending";
}
