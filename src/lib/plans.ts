// Single source of truth for Meet-Date-Party plans, EUR launch pricing and per-plan limits.
// Pure, client- and server-safe (no DB, no Stripe, no billing side effects).
// During launch every paid plan is free; limits are NOT enforced unless PLAN_LIMITS_ENFORCED=true.
import { CONTACT_EMAIL } from "@/lib/legal";

export const PLAN_IDS = ["free", "plus", "pro", "max", "ultra", "business"] as const;
export type PlanId = (typeof PLAN_IDS)[number];

export const PLAN_LIMIT_KEYS = [
  "dailyLikes",
  "superLikesPerDay",
  "seeWhoLikedYou",
  "rewind",
  "boostsPerMonth",
  "advancedFilters",
  "incognito",
  "eventReminders",
  "communitiesCanCreate",
  "organizerTools",
] as const;
export type PlanLimitKey = (typeof PLAN_LIMIT_KEYS)[number];

/** `null` means unlimited for numeric limits so JSON serialization stays lossless. */
export type PlanLimitValue = number | boolean | null;

export type PlanLimits = Record<PlanLimitKey, PlanLimitValue>;

export type Plan = {
  id: PlanId;
  name: string;
  tagline: string;
  currency: "EUR";
  /** Monthly price in euro cents, or `null` for custom Business pricing. */
  monthlyCents: number | null;
  /** Yearly price in euro cents (10 months = 2 months free), or `null` for Business. */
  yearlyCents: number | null;
  /** Paid plans are free during launch; nobody is charged. */
  launchFree: boolean;
  /** Highlighted card on /pricing and the dating upgrade screen. */
  recommended?: boolean;
  /** Contact-only plan (Business). */
  contactOnly?: boolean;
  contactEmail?: string;
  highlights: readonly string[];
  limits: PlanLimits;
};

export const PLANS: readonly Plan[] = [
  {
    id: "free",
    name: "Free",
    tagline: "Discover events, join communities and start meeting people.",
    currency: "EUR",
    monthlyCents: 0,
    yearlyCents: 0,
    launchFree: false,
    highlights: [
      "Browse all public events and venues",
      "RSVP, save events and join communities",
      "Basic dating discovery and messaging",
      "Event reminders for saved events",
    ],
    limits: {
      dailyLikes: 20,
      superLikesPerDay: 1,
      seeWhoLikedYou: false,
      rewind: false,
      boostsPerMonth: 0,
      advancedFilters: false,
      incognito: false,
      eventReminders: true,
      communitiesCanCreate: 1,
      organizerTools: false,
    },
  },
  {
    id: "plus",
    name: "Plus",
    tagline: "A bit more room to connect and make plans.",
    currency: "EUR",
    monthlyCents: 299,
    yearlyCents: 2990,
    launchFree: true,
    highlights: [
      "50 daily likes and 3 super likes per day",
      "Rewind your last swipe",
      "1 profile boost per month",
      "Create up to 3 communities",
    ],
    limits: {
      dailyLikes: 50,
      superLikesPerDay: 3,
      seeWhoLikedYou: false,
      rewind: true,
      boostsPerMonth: 1,
      advancedFilters: false,
      incognito: false,
      eventReminders: true,
      communitiesCanCreate: 3,
      organizerTools: false,
    },
  },
  {
    id: "pro",
    name: "Pro",
    tagline: "See who likes you and unlock full discovery filters.",
    currency: "EUR",
    monthlyCents: 599,
    yearlyCents: 5990,
    launchFree: true,
    recommended: true,
    highlights: [
      "Unlimited daily likes and 5 super likes per day",
      "See who liked you",
      "Advanced dating filters and rewind",
      "3 boosts per month and up to 5 communities",
    ],
    limits: {
      dailyLikes: null,
      superLikesPerDay: 5,
      seeWhoLikedYou: true,
      rewind: true,
      boostsPerMonth: 3,
      advancedFilters: true,
      incognito: false,
      eventReminders: true,
      communitiesCanCreate: 5,
      organizerTools: false,
    },
  },
  {
    id: "max",
    name: "Max",
    tagline: "Extra visibility and privacy controls for active members.",
    currency: "EUR",
    monthlyCents: 999,
    yearlyCents: 9990,
    launchFree: true,
    highlights: [
      "Everything in Pro",
      "Incognito browsing mode",
      "10 super likes per day and 5 boosts per month",
      "Create up to 10 communities",
    ],
    limits: {
      dailyLikes: null,
      superLikesPerDay: 10,
      seeWhoLikedYou: true,
      rewind: true,
      boostsPerMonth: 5,
      advancedFilters: true,
      incognito: true,
      eventReminders: true,
      communitiesCanCreate: 10,
      organizerTools: false,
    },
  },
  {
    id: "ultra",
    name: "Ultra",
    tagline: "Unlimited community creation and maximum monthly visibility.",
    currency: "EUR",
    monthlyCents: 1499,
    yearlyCents: 14990,
    launchFree: true,
    highlights: [
      "Everything in Max",
      "Unlimited super likes and unlimited communities",
      "10 profile boosts per month",
      "Incognito mode",
    ],
    limits: {
      dailyLikes: null,
      superLikesPerDay: null,
      seeWhoLikedYou: true,
      rewind: true,
      boostsPerMonth: 10,
      advancedFilters: true,
      incognito: true,
      eventReminders: true,
      communitiesCanCreate: null,
      organizerTools: false,
    },
  },
  {
    id: "business",
    name: "Business",
    tagline: "For venues, promoters and event organizers running events.",
    currency: "EUR",
    monthlyCents: null,
    yearlyCents: null,
    launchFree: true,
    contactOnly: true,
    contactEmail: CONTACT_EMAIL,
    highlights: [
      "Everything in Ultra for your organizer account",
      "Organizer dashboard and ticketing tools",
      "Unlimited community creation",
      "Dedicated setup by email",
    ],
    limits: {
      dailyLikes: null,
      superLikesPerDay: null,
      seeWhoLikedYou: true,
      rewind: true,
      boostsPerMonth: 10,
      advancedFilters: true,
      incognito: true,
      eventReminders: true,
      communitiesCanCreate: null,
      organizerTools: true,
    },
  },
];

export const PLAN_LIMIT_LABELS: Record<PlanLimitKey, string> = {
  dailyLikes: "Daily likes",
  superLikesPerDay: "Super likes per day",
  seeWhoLikedYou: "See who liked you",
  rewind: "Rewind last swipe",
  boostsPerMonth: "Boosts per month",
  advancedFilters: "Advanced filters",
  incognito: "Incognito mode",
  eventReminders: "Event reminders",
  communitiesCanCreate: "Communities you can create",
  organizerTools: "Organizer tools & ticketing",
};

/** Full-access limit returned while PLAN_LIMITS_ENFORCED is false (default during launch). */
const LAUNCH_FULL_ACCESS: PlanLimits = {
  dailyLikes: null,
  superLikesPerDay: null,
  seeWhoLikedYou: true,
  rewind: true,
  boostsPerMonth: null,
  advancedFilters: true,
  incognito: true,
  eventReminders: true,
  communitiesCanCreate: null,
  organizerTools: true,
};

export const PLAN_BY_ID: Record<PlanId, Plan> = Object.fromEntries(
  PLANS.map((p) => [p.id, p]),
) as Record<PlanId, Plan>;

export function isPlanId(v: unknown): v is PlanId {
  return typeof v === "string" && (PLAN_IDS as readonly string[]).includes(v);
}

export function getPlan(id: string | null | undefined): Plan {
  if (id === "premium" || id === "mdp_dating_premium_monthly") return PLAN_BY_ID.pro;
  if (id === "mdp_dating_plus_monthly") return PLAN_BY_ID.plus;
  return isPlanId(id) ? PLAN_BY_ID[id] : PLAN_BY_ID.free;
}

/** True only when PLAN_LIMITS_ENFORCED is explicitly set to "true". Default: false. */
export function isPlanLimitsEnforced(env: Record<string, string | undefined> = typeof process !== "undefined" ? process.env : {}): boolean {
  return env.NODE_ENV !== "production" && env.PLAN_LIMITS_ENFORCED === "true";
}

/**
 * Returns the effective limit for `user` and `key`.
 * When `PLAN_LIMITS_ENFORCED` is false (default during launch), everyone gets full access (`null` = unlimited, `true` = included).
 */
export function planLimit<K extends PlanLimitKey>(
  user: { plan?: string | null } | null | undefined,
  key: K,
  options?: { enforced?: boolean },
): PlanLimitValue {
  const enforced = options?.enforced ?? isPlanLimitsEnforced();
  if (!enforced) return LAUNCH_FULL_ACCESS[key];
  return getPlan(user?.plan).limits[key];
}

export function formatEur(cents: number): string {
  if (cents === 0) return "€0";
  return `€${(cents / 100).toFixed(2)}`;
}

export function formatLimit(value: PlanLimitValue): string {
  if (value === null) return "Unlimited";
  if (typeof value === "boolean") return value ? "Included" : "—";
  if (value === 0) return "—";
  return String(value);
}

export const PRICING_FAQ: readonly { q: string; a: string }[] = [
  {
    q: "Do I have to pay anything right now?",
    a: "No. Paid plans are free while we launch. We'll tell you before any charge.",
  },
  {
    q: "Will my card be charged automatically?",
    a: "No. We do not ask for card details for Meet-Date-Party plans during launch, and nothing is charged automatically.",
  },
  {
    q: "What currency are prices shown in?",
    a: "All prices are shown in euros (EUR) only.",
  },
  {
    q: "How does yearly billing work once paid plans start?",
    a: "Yearly plans give you 2 months free compared to paying monthly — you pay for 10 months and get 12.",
  },
  {
    q: "What is included in the Business plan?",
    a: `Business is for venues, promoters and event organizers who need organizer tools and ticketing. Email ${CONTACT_EMAIL} and we'll set up what you need.`,
  },
  {
    q: "Do I keep full access during launch?",
    a: "Yes. While plan limits are turned off during launch, everyone can use the platform without hitting paid caps. We'll give clear notice before any change.",
  },
];

export const PRICING_CONTACT_EMAIL = CONTACT_EMAIL;

export const PLAN_CATALOGUE_VERSION = 1;

export function planReference(code: string | null | undefined, version = PLAN_CATALOGUE_VERSION) {
  const plan = getPlan(version === PLAN_CATALOGUE_VERSION ? code : null);
  return { version: PLAN_CATALOGUE_VERSION, id: plan.id, name: plan.name };
}

/** Public launch response deliberately projects only fields needed by plan selectors. */
export function launchCatalogue() {
  return {
    version: PLAN_CATALOGUE_VERSION,
    billing: false,
    plans: PLANS.map(({ id, name, contactOnly }) => ({
      id, name, contactOnly: !!contactOnly, limits: { ...LAUNCH_FULL_ACCESS },
    })),
  };
}
