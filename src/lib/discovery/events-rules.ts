// Pure authorization and RSVP state rules for events (DB-free, unit-tested in tests/events-rules.test.ts).

export type Visibility = "PUBLIC" | "UNLISTED" | "PRIVATE";
export type EventStatusT = "DRAFT" | "PENDING_REVIEW" | "PUBLISHED" | "CANCELED" | "REJECTED";
export type RsvpStatusT = "INTERESTED" | "GOING" | "WAITLIST" | "PENDING_APPROVAL" | "DECLINED" | "CANCELED";

export type AccessEvent = {
  visibility: Visibility;
  status: EventStatusT;
  isAdult: boolean;
  createdById: string | null;
  organizerOwnerId?: string | null;
};
export type AccessViewer = { id: string; role: string } | null;
export type AccessFacts = {
  invited?: boolean; // EventInvite row for the viewer
  hasRsvp?: boolean; // any non-canceled RSVP by the viewer
  tokenOk?: boolean; // ?invite=<token> matched the stored hash
  blocked?: boolean; // UserBlock in either direction between viewer and creator
  adultOptIn?: boolean; // ?adult=1 requested
};

export const isAdmin = (v: AccessViewer) => v?.role === "ADMIN";
export function canManage(e: Pick<AccessEvent, "createdById" | "organizerOwnerId">, v: AccessViewer) {
  if (!v) return false;
  return isAdmin(v) || (!!e.createdById && e.createdById === v.id) || (!!e.organizerOwnerId && e.organizerOwnerId === v.id);
}

export type AccessResult = { ok: true } | { ok: false; reason: "not-found" | "adult-gate" };

/**
 * Whether the viewer may see an event's detail page.
 * - Admins and managers always.
 * - Blocked relationships hide the event (reported as not-found so nothing leaks).
 * - Non-published, non-canceled events (draft, review, rejected) only for managers.
 * - PRIVATE and UNLISTED events: invitees, people who already RSVPed, or holders of the invite link token.
 *   (They differ only in labelling: neither is ever listed in discovery or search.)
 * - 18+ events: the viewer must be signed in and opt in with ?adult=1, unless invited or already RSVPed.
 */
export function canViewEvent(e: AccessEvent, v: AccessViewer, f: AccessFacts = {}): AccessResult {
  if (canManage(e, v)) return { ok: true };
  if (f.blocked) return { ok: false, reason: "not-found" };
  if (e.status !== "PUBLISHED" && e.status !== "CANCELED") return { ok: false, reason: "not-found" };
  const personal = !!(f.invited || f.hasRsvp);
  if (e.visibility !== "PUBLIC" && !(personal || f.tokenOk)) return { ok: false, reason: "not-found" };
  if (e.isAdult && !personal && !(v && f.adultOptIn)) return { ok: false, reason: "adult-gate" };
  return { ok: true };
}

/** Whether the viewer may RSVP (requires sign-in and view access; canceled events refuse). */
export function canRsvp(e: AccessEvent, v: AccessViewer, f: AccessFacts = {}) {
  if (!v) return false;
  if (e.status !== "PUBLISHED") return false;
  return canViewEvent(e, v, { ...f, adultOptIn: true }).ok && !f.blocked;
}

/** Submission status for a user-created event. */
export function submissionStatus(input: { isAdult: boolean; category: string; visibility: Visibility }, viewerIsAdmin: boolean, reviewAll = false): EventStatusT {
  if (viewerIsAdmin) return "PUBLISHED";
  // Configuration "Review new events first": invitation-only events reach nobody but the guests, so they are not held back.
  if (reviewAll && input.visibility === "PUBLIC") return "PENDING_REVIEW";
  if (input.isAdult) return "PENDING_REVIEW";
  if (input.category === "private-party" && input.visibility === "PUBLIC") return "PENDING_REVIEW";
  return "PUBLISHED";
}

type ReviewedFields = { isAdult: boolean; category: string; visibility: Visibility; title: string; description?: string | null; imageUrl?: string | null; venueId?: string | null; venueName?: string | null };
/**
 * Whether an edit sends a PUBLISHED event back to review. Staff edits never do. Changing what made an event need
 * review (adult, category, visibility) does whenever the new version needs review. With "Review new events first"
 * on, a public event whose title, description, image or venue changes is reviewed again too (owner decision OD-4),
 * so an approved event cannot be swapped for something else afterwards. Guests keep their RSVPs.
 */
export function editNeedsReview(before: ReviewedFields & { status: EventStatusT }, after: ReviewedFields, viewerIsAdmin: boolean, reviewAll = false): boolean {
  if (viewerIsAdmin || before.status !== "PUBLISHED") return false;
  if (submissionStatus(after, false, reviewAll) !== "PENDING_REVIEW") return false;
  const same = (a?: string | null, b?: string | null) => (a ?? "") === (b ?? "");
  const gate = before.isAdult !== after.isAdult || before.category !== after.category || before.visibility !== after.visibility;
  const content = !same(before.title, after.title) || !same(before.description, after.description) || !same(before.imageUrl, after.imageUrl) || !same(before.venueId, after.venueId) || !same(before.venueName, after.venueName);
  return gate || (reviewAll && after.visibility === "PUBLIC" && content);
}

/** Statuses that take a capacity seat. */
export const SEAT_STATUSES: RsvpStatusT[] = ["GOING"];
export const ACTIVE_STATUSES: RsvpStatusT[] = ["INTERESTED", "GOING", "WAITLIST", "PENDING_APPROVAL"];

export type RsvpDecision = { status: RsvpStatusT } | { error: string };

/**
 * Decide the stored status for an RSVP request.
 * @param goingOthers GOING count excluding the requester.
 */
export function decideRsvp(input: {
  want: "INTERESTED" | "GOING";
  current?: RsvpStatusT | null;
  capacity: number | null;
  goingOthers: number;
  requireApproval: boolean;
  waitlist: boolean;
  isManager: boolean;
}): RsvpDecision {
  const { want, current, capacity, goingOthers, requireApproval, waitlist, isManager } = input;
  if (current === "DECLINED" && !isManager) return { error: "The organizer declined this request." };
  if (want === "INTERESTED") return { status: "INTERESTED" };
  if (current === "GOING") return { status: "GOING" };
  if (current === "PENDING_APPROVAL") return { status: "PENDING_APPROVAL" };
  if (current === "WAITLIST" && capacity !== null && goingOthers >= capacity) return { status: "WAITLIST" };
  if (requireApproval && !isManager) return { status: "PENDING_APPROVAL" };
  if (capacity !== null && goingOthers >= capacity) return waitlist ? { status: "WAITLIST" } : { error: "This event is full." };
  return { status: "GOING" };
}

/** Status after a manager approves a pending request. */
export function approvalStatus(capacity: number | null, going: number, waitlist: boolean): RsvpStatusT | null {
  if (capacity === null || going < capacity) return "GOING";
  return waitlist ? "WAITLIST" : null;
}

/** Which waitlisted RSVPs get promoted (oldest first) when seats are free. */
export function pickPromotions<T extends { id: string; createdAt: Date }>(capacity: number | null, going: number, waitlisted: T[]): T[] {
  const sorted = [...waitlisted].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.id.localeCompare(b.id));
  if (capacity === null) return sorted;
  return sorted.slice(0, Math.max(0, capacity - going));
}

/** Validates an RFC 5545 RRULE value (informational; we store and show it, we do not expand it). */
export function validRrule(v: string) {
  if (v === "") return true;
  if (v.length > 300) return false;
  const body = v.replace(/^RRULE:/, "");
  if (!/^FREQ=(DAILY|WEEKLY|MONTHLY|YEARLY)(;[A-Z]+=[A-Z0-9,+\-]+)*$/.test(body)) return false;
  const keys = body.split(";").map((p) => p.split("=")[0]);
  const allowed = new Set(["FREQ", "INTERVAL", "COUNT", "UNTIL", "BYDAY", "BYMONTHDAY", "BYMONTH", "BYSETPOS", "WKST"]);
  return keys.every((k) => allowed.has(k)) && new Set(keys).size === keys.length;
}

const DAYS: Record<string, string> = { MO: "Monday", TU: "Tuesday", WE: "Wednesday", TH: "Thursday", FR: "Friday", SA: "Saturday", SU: "Sunday" };
/** Short human description of a recurrence rule. */
export function describeRrule(v: string) {
  if (!v || !validRrule(v)) return "";
  const kv = Object.fromEntries(v.replace(/^RRULE:/, "").split(";").map((p) => p.split("=") as [string, string]));
  const n = Number(kv.INTERVAL ?? 1);
  const unit = { DAILY: "day", WEEKLY: "week", MONTHLY: "month", YEARLY: "year" }[kv.FREQ as string] ?? "";
  let s = n > 1 ? `Every ${n} ${unit}s` : `Every ${unit}`;
  if (kv.BYDAY) {
    const days = kv.BYDAY.split(",").map((d: string) => {
      const m = /^([+-]?\d)?(MO|TU|WE|TH|FR|SA|SU)$/.exec(d);
      if (!m) return d;
      const ord = m[1] ? { "1": "first", "2": "second", "3": "third", "4": "fourth", "-1": "last" }[m[1].replace("+", "")] ?? m[1] : "";
      return (ord ? `the ${ord} ` : "") + DAYS[m[2]];
    });
    s += " on " + days.join(", ");
  }
  if (kv.COUNT) s += `, ${kv.COUNT} times`;
  if (kv.UNTIL) s += `, until ${kv.UNTIL.slice(0, 4)}-${kv.UNTIL.slice(4, 6)}-${kv.UNTIL.slice(6, 8)}`;
  return s;
}

const DAY_KEYS = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];
/** The usual repeat choices for a start such as "2026-12-18T20:00" (datetime-local), as [rule, label]. */
export function repeatChoices(start: string): [string, string][] {
  const d = /^(\d{4})-(\d{2})-(\d{2})/.exec(start);
  const rules = ["FREQ=DAILY"];
  if (d) {
    const day = Number(d[3]);
    const key = DAY_KEYS[new Date(Date.UTC(Number(d[1]), Number(d[2]) - 1, day)).getUTCDay()];
    const week = Math.ceil(day / 7);
    // A fifth weekday does not exist in every month: that choice becomes "last".
    rules.push(`FREQ=WEEKLY;BYDAY=${key}`, `FREQ=WEEKLY;INTERVAL=2;BYDAY=${key}`, `FREQ=MONTHLY;BYDAY=${week > 4 ? -1 : week}${key}`);
  } else rules.push("FREQ=WEEKLY", "FREQ=WEEKLY;INTERVAL=2", "FREQ=MONTHLY");
  rules.push("FREQ=YEARLY");
  return rules.map((r) => [r, describeRrule(r)]);
}

/** Ticket codes: 12 chars from an unambiguous alphabet, formatted MDP-XXXX-XXXX-XXXX. */
const ALPHA = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export function ticketCode(random: (n: number) => Uint8Array) {
  const b = random(12);
  let s = "";
  for (let i = 0; i < 12; i++) s += ALPHA[b[i] % 32];
  return `MDP-${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8)}`;
}
export const normalizeTicketCode = (raw: string) => {
  const c = raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const body = c.startsWith("MDP") ? c.slice(3) : c;
  return body.length === 12 ? `MDP-${body.slice(0, 4)}-${body.slice(4, 8)}-${body.slice(8)}` : null;
};
