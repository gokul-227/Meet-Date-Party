// What a report is about, in words: staff decide on a title or a name, not on a database id.
import { db } from "@/lib/db";
import { setting } from "@/lib/platform-settings";

export type ReportTarget = { label: string; href: string | null; ownerId: string | null; owner: string | null };
const person = { select: { id: true, username: true } } as const;
const clip = (text: string) => {
  const t = text.replace(/\s+/g, " ").trim();
  return t.length > 120 ? t.slice(0, 119) + "…" : t;
};

/** Map of `<TYPE>:<id>` to label, public page and owner. Targets that no longer exist are left out. */
export async function reportTargets(list: { type: string; id: string | null }[]) {
  const ids = (type: string) => [...new Set(list.filter((r) => r.type === type && r.id).map((r) => r.id!))];
  const out = new Map<string, ReportTarget>();
  const add = (type: string, id: string, label: string, href: string | null, owner: { id: string; username: string } | null) =>
    out.set(`${type}:${id}`, { label: clip(label) || "Photo or video without text", href, ownerId: owner?.id ?? null, owner: owner?.username ?? null });
  const where = (type: string) => ({ id: { in: ids(type) } });
  const some = <T>(type: string, read: () => Promise<T[]>): Promise<T[]> => (ids(type).length ? read() : Promise.resolve([]));
  const [posts, events, venues, communities, users, outings, stories, messages, comments, webPosts] = await Promise.all([
    some("POST", () => db.post.findMany({ where: where("POST"), select: { id: true, body: true, author: person } })),
    some("EVENT", () => db.event.findMany({ where: where("EVENT"), select: { id: true, slug: true, title: true, createdBy: person } })),
    some("VENUE", () => db.venue.findMany({ where: where("VENUE"), select: { id: true, slug: true, name: true, claimedBy: person } })),
    some("COMMUNITY", () => db.community.findMany({ where: where("COMMUNITY"), select: { id: true, slug: true, name: true, owner: person } })),
    some("USER", () => db.user.findMany({ where: where("USER"), select: { id: true, name: true, username: true } })),
    some("OUTING", () => db.outing.findMany({ where: where("OUTING"), select: { id: true, title: true, host: person } })),
    some("STORY", () => db.story.findMany({ where: where("STORY"), select: { id: true, text: true, author: person } })),
    some("MESSAGE", () => db.message.findMany({ where: where("MESSAGE"), select: { id: true, body: true, sender: person } })),
    some("COMMENT", () => db.comment.findMany({ where: where("COMMENT"), select: { id: true, body: true, author: person } })),
    some("WEBPOST", () => db.webPost.findMany({ where: where("WEBPOST"), select: { id: true, title: true, url: true, feed: { select: { name: true } } } })),
  ]);
  for (const p of posts) add("POST", p.id, p.body, null, p.author);
  for (const e of events) add("EVENT", e.id, e.title, `/events/${e.slug}`, e.createdBy);
  for (const v of venues) add("VENUE", v.id, v.name, `/venues/${v.slug}`, v.claimedBy);
  for (const c of communities) add("COMMUNITY", c.id, c.name, `/communities/${c.slug}`, c.owner);
  for (const u of users) add("USER", u.id, `${u.name} (@${u.username})`, null, u);
  for (const o of outings) add("OUTING", o.id, o.title, `/go-together/${o.id}`, o.host);
  for (const s of stories) add("STORY", s.id, s.text, null, s.author);
  for (const m of messages) add("MESSAGE", m.id, m.body, null, m.sender);
  for (const c of comments) add("COMMENT", c.id, c.body, null, c.author);
  for (const w of webPosts) add("WEBPOST", w.id, `From ${w.feed.name}: ${w.title}`, w.url, null);
  return out;
}

/** Targets with as many open reports as "Reports before priority review" asks for (Configuration; 0 = off). */
export async function priorityTargets(): Promise<Set<string>> {
  const least = await setting("moderation.autoHideReportThreshold", 0);
  if (!least) return new Set();
  const open = await db.report.findMany({ where: { status: "OPEN" }, select: { targetType: true, targetId: true, postId: true } });
  const count = new Map<string, number>();
  for (const r of open) {
    const key = `${r.targetType}:${r.targetId ?? r.postId}`;
    count.set(key, (count.get(key) ?? 0) + 1);
  }
  return new Set([...count].filter(([, n]) => n >= least).map(([key]) => key));
}
