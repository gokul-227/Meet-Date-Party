// Staff side of "From around the web" (docs/ops/WEB_POSTS.md): feeds (switch on/off, refresh soon), stored posts
// (hide, show again) and the block list (web addresses, authors, words). Every change writes one AuditLog row.
// Fetching itself happens only in the job worker: "Refresh soon" just moves the feed to the front of the queue.
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { HttpError } from "@/lib/security";
import { blockedBy, type BlockLists } from "@/lib/web-posts/filter";
import { hostOf } from "@/lib/web-posts/parse";
import { type Actor, audited, ci, paged, paging } from "./core";

export const webListFilter = z.object({
  q: z.string().max(100).optional(),
  status: z.string().max(30).optional(),
  feed: z.string().max(40).optional(),
  page: z.coerce.number().optional(),
  take: z.coerce.number().optional(),
});
type F = z.infer<typeof webListFilter>;

export async function listWebFeeds() {
  const [feeds, counts] = await Promise.all([
    db.webFeed.findMany({
      orderBy: [{ kind: "asc" }, { key: "asc" }],
      select: {
        id: true, key: true, kind: true, name: true, url: true, homepage: true, license: true, licenseUrl: true, attribution: true,
        termsUrl: true, termsCheckedAt: true, enabled: true, intervalMinutes: true, maxItems: true, lastFetchedAt: true,
        nextFetchAt: true, lastStatus: true, lastError: true, failures: true,
      },
    }),
    db.webPost.groupBy({ by: ["feedId"], _count: { _all: true } }),
  ]);
  const n = new Map(counts.map((c) => [c.feedId, c._count._all]));
  return { rows: feeds.map((f) => ({ ...f, posts: n.get(f.id) ?? 0 })), off: /^(off|0|false|no)$/i.test(process.env.WEB_POSTS ?? "") };
}

export async function setWebFeedEnabled(actor: Actor, id: string, enabled: boolean, reason = "", via = "console") {
  const f = await db.webFeed.findUnique({ where: { id }, select: { key: true } });
  if (!f) throw new HttpError(404, "Feed not found.");
  // Switching on clears the failure count and makes the feed due now.
  const data: Prisma.WebFeedUpdateInput = enabled ? { enabled, failures: 0, lastError: "", nextFetchAt: new Date() } : { enabled };
  await audited(actor, enabled ? "admin.webfeed.enable" : "admin.webfeed.disable", id, via, (tx) => tx.webFeed.update({ where: { id }, data }), `${f.key} ${reason}`.trim());
  return { ok: true };
}

export async function refreshWebFeedSoon(actor: Actor, id: string, via = "console") {
  const f = await db.webFeed.findUnique({ where: { id }, select: { key: true, enabled: true } });
  if (!f) throw new HttpError(404, "Feed not found.");
  if (!f.enabled) throw new HttpError(409, "Switch the feed on first.");
  await audited(actor, "admin.webfeed.refresh", id, via, (tx) => tx.webFeed.update({ where: { id }, data: { nextFetchAt: new Date(0) } }), f.key);
  return { ok: true, note: "The worker reads it within 15 minutes." };
}

export async function listWebPostsAdmin(f: F) {
  const p = paging(f);
  const where: Prisma.WebPostWhereInput = {
    hidden: f.status === "hidden" ? true : f.status === "visible" ? false : undefined,
    feedId: f.feed || undefined,
    OR: f.q ? [{ id: f.q }, { title: ci(f.q) }, { author: ci(f.q) }, { url: ci(f.q) }] : undefined,
  };
  const [rows, total] = await Promise.all([
    db.webPost.findMany({
      where, orderBy: { publishedAt: "desc" }, take: p.take, skip: p.skip,
      select: { id: true, title: true, excerpt: true, author: true, authorUrl: true, url: true, publishedAt: true, topics: true, cityIds: true, hidden: true, hiddenReason: true, feed: { select: { name: true } } },
    }),
    db.webPost.count({ where }),
  ]);
  const reports = rows.length
    ? await db.report.groupBy({ by: ["targetId"], where: { targetType: "WEBPOST", targetId: { in: rows.map((r) => r.id) }, status: "OPEN" }, _count: { _all: true } })
    : [];
  const open = new Map(reports.map((r) => [r.targetId, r._count._all]));
  return paged(rows.map((r) => ({ ...r, openReports: open.get(r.id) ?? 0 })), total, p);
}

export async function setWebPostHidden(actor: Actor, id: string, hidden: boolean, reason = "", via = "console") {
  const post = await db.webPost.findUnique({ where: { id }, select: { url: true } });
  if (!post) throw new HttpError(404, "Post not found.");
  await audited(
    actor, hidden ? "admin.webpost.hide" : "admin.webpost.show", id, via,
    (tx) => tx.webPost.update({ where: { id }, data: { hidden, hiddenReason: hidden ? (reason || "hidden by staff").slice(0, 200) : "" } }),
    `${post.url} ${reason}`.trim(),
  );
  return { ok: true };
}

export const WEB_BLOCK_KINDS = ["DOMAIN", "AUTHOR", "WORD"] as const;
export const webBlockInput = z.object({
  kind: z.enum(WEB_BLOCK_KINDS),
  value: z.string().trim().min(2, "Enter what to block.").max(300),
  note: z.string().trim().max(300).default(""),
});

/** The stored form of a block: a bare lower-case host for DOMAIN, the link or name as given for AUTHOR, a lower-case word. */
export function normaliseBlock(kind: (typeof WEB_BLOCK_KINDS)[number], value: string): string {
  const v = value.trim();
  if (kind === "DOMAIN") {
    const host = hostOf(/^[a-z]+:\/\//i.test(v) ? v : `https://${v}`);
    if (!host || !host.includes(".")) throw new HttpError(400, "Enter a web address such as example.com.");
    return host.replace(/^www\./, "");
  }
  if (kind === "WORD") return v.toLowerCase();
  return v;
}

export async function listWebBlocks() {
  return { rows: await db.webBlock.findMany({ orderBy: { createdAt: "desc" }, take: 500, select: { id: true, kind: true, value: true, note: true, createdAt: true } }) };
}

/** Adds a block and deletes stored posts it matches (in batches of 500). The importer drops new ones. */
export async function addWebBlock(actor: Actor, input: z.infer<typeof webBlockInput>, via = "console") {
  const value = normaliseBlock(input.kind, input.value);
  const exists = await db.webBlock.findUnique({ where: { kind_value: { kind: input.kind, value } }, select: { id: true } });
  if (exists) return { ok: true, id: exists.id, removed: 0, duplicate: true };
  const block = await audited(actor, "admin.webblock.add", `${input.kind}:${value}`.slice(0, 190), via,
    (tx) => tx.webBlock.create({ data: { kind: input.kind, value, note: input.note, createdById: actor.id }, select: { id: true } }), input.note);
  const lists: BlockLists = { words: input.kind === "WORD" ? [value] : [], hosts: input.kind === "DOMAIN" ? [value] : [], authors: input.kind === "AUTHOR" ? [value] : [] };
  const removed = await removeMatching(lists);
  return { ok: true, id: block.id, removed, duplicate: false };
}

export async function removeMatching(lists: BlockLists): Promise<number> {
  let removed = 0;
  let cursor: string | undefined;
  for (;;) {
    const rows = await db.webPost.findMany({
      where: cursor ? { id: { gt: cursor } } : {}, take: 500, orderBy: { id: "asc" },
      select: { id: true, url: true, authorUrl: true, author: true, title: true, excerpt: true },
    });
    if (!rows.length) break;
    cursor = rows[rows.length - 1]!.id;
    const hit = rows.filter((r) => blockedBy(r, lists)).map((r) => r.id);
    if (hit.length) removed += (await db.webPost.deleteMany({ where: { id: { in: hit } } })).count;
    if (rows.length < 500) break;
  }
  return removed;
}

export async function removeWebBlock(actor: Actor, id: string, reason = "", via = "console") {
  const b = await db.webBlock.findUnique({ where: { id }, select: { kind: true, value: true } });
  if (!b) throw new HttpError(404, "Block not found.");
  await audited(actor, "admin.webblock.remove", id, via, (tx) => tx.webBlock.delete({ where: { id } }), `${b.kind}:${b.value} ${reason}`.trim());
  return { ok: true };
}
