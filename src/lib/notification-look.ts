// What a notification is about, in one place: its filter group, its button and how repeats are merged.
export type NoticeArea = "events" | "people" | "dating" | "creators" | "other";
type Look = { area: NoticeArea; action: string };
const EXACT: Record<string, Look> = {
  "event.rsvp.request": { area: "events", action: "Answer" },
  "event.invite": { area: "events", action: "See invite" },
  "event.changed": { area: "events", action: "What changed" },
  "event.canceled": { area: "events", action: "Details" },
  "event.feed_failed": { area: "events", action: "Fix it" },
  "event.review": { area: "other", action: "Review" },
  "venue.review": { area: "other", action: "Review" },
  "venue.claim": { area: "other", action: "Review" },
  chat: { area: "people", action: "Reply" },
  message: { area: "people", action: "Reply" },
  comment: { area: "people", action: "Reply" },
  like: { area: "people", action: "See post" },
  share: { area: "people", action: "See post" },
  follow: { area: "people", action: "See who" },
  invite: { area: "people", action: "Your invites" },
  welcome: { area: "other", action: "Look around" },
  dating_like: { area: "dating", action: "See who" },
  dating_match: { area: "dating", action: "Say hi" },
  dating_message: { area: "dating", action: "Reply" },
  dating_account: { area: "dating", action: "Open" },
  dating_photo: { area: "dating", action: "Open" },
  report: { area: "other", action: "See decision" },
};
const FAMILY: Record<string, Look> = {
  event: { area: "events", action: "See event" },
  venue: { area: "events", action: "See place" },
  organizer: { area: "events", action: "Open page" },
  outing: { area: "people", action: "Open plan" },
  community: { area: "people", action: "Open group" },
  creator: { area: "creators", action: "Open" },
  subscriber: { area: "creators", action: "See who" },
  payout: { area: "creators", action: "Earnings" },
  ppv: { area: "creators", action: "Open" },
};
export function noticeLook(type: string, text = ""): Look {
  const look = EXACT[type] ?? FAMILY[type.split(".")[0]] ?? { area: "other", action: "Open" };
  return / asked to join /.test(text) ? { ...look, action: "Answer" } : look;
}

type Row = { id: string; type: string; text: string; href: string; readAt: string | null; createdAt: string };
/** Decisions and account news: each says something different, so two of them never fold into "+1 more". */
const OUTCOME = new Set(["payout", "age", "report", "dating_account", "dating_photo", "event.review", "venue.review", "venue.claim", "event.canceled", "event.changed"]);
export type Merged<T extends Row> = T & { ids: string[]; more: number };
/** News about the same thing becomes one row: the newest text, "+2 more", unread while any of them is. */
export function mergeNotices<T extends Row>(rows: T[], dayOf: (iso: string) => string): Merged<T>[] {
  const out = new Map<string, Merged<T>>();
  for (const n of rows) {
    const key = [dayOf(n.createdAt), n.type, n.href, OUTCOME.has(n.type) ? n.id : ""].join("|");
    const seen = out.get(key);
    if (!seen) out.set(key, { ...n, ids: n.readAt ? [] : [n.id], more: 0 });
    else {
      seen.more += 1;
      if (!n.readAt) {
        seen.ids.push(n.id);
        seen.readAt = null;
      }
    }
  }
  return [...out.values()];
}
