// "From around the web" API (docs/ops/WEB_POSTS.md). Prefix `web-posts`.
//   GET  web-posts?city=<slug>&topic=<slug>&before=<iso>&limit=n   public, also signed out; cached; noindex
//   POST web-posts/<id>/discuss  { note }                  a normal member post that links to the outside post
//   POST web-posts/<id>/share    { community, note }       the same, in a community the member belongs to
// Reports use the common report API (reports-v2, targetType WEBPOST); hiding for oneself is kept in the browser.
import { z } from "zod";
import { db } from "@/lib/db";
import { assert, audit, rateLimit, HttpError } from "@/lib/security";
import { assertAllowedText } from "@/lib/discovery/admin-moderation";
import { listWebPosts, linkPostBody, PAGE_MAX, visibleWhere } from "@/lib/web-posts/read";
import { body, idSchema, ok, q, qInt, signedIn, type Ctx, type Handler } from "../http";

const noteSchema = z.object({ note: z.string().trim().max(2000).default("") });
const shareSchema = noteSchema.extend({ community: z.string().trim().min(1).max(120) });

async function visiblePost(id: string) {
  const p = await db.webPost.findFirst({ where: { id: idSchema.parse(id), ...visibleWhere() }, select: { id: true, title: true, url: true, feed: { select: { name: true } } } });
  if (!p) throw new HttpError(404, "This post is no longer available.");
  return p;
}

async function list(ctx: Ctx) {
  const citySlug = q(ctx, "city", 80);
  const city = citySlug ? await db.city.findUnique({ where: { slug: citySlug.toLowerCase() }, select: { id: true } }) : null;
  if (citySlug && !city) return ok({ items: [], next: null });
  const take = qInt(ctx, "limit", 10, 1, PAGE_MAX);
  const items = await listWebPosts({ cityId: city?.id, topic: q(ctx, "topic", 40), before: q(ctx, "before", 40), take });
  const res = ok({ items, next: items.length === take ? items[items.length - 1]!.publishedAt : null });
  // Outside posts are not our content: search engines must not index them on our pages.
  res.headers.set("X-Robots-Tag", "noindex");
  res.headers.set("Cache-Control", ctx.user ? "private, max-age=60" : "public, max-age=120, s-maxage=120");
  return res;
}

export const webPostsHandler: Handler = async (ctx) => {
  if (ctx.path[0] !== "web-posts") return null;
  const [, id, action] = ctx.path;
  if (ctx.method === "GET" && !id) return list(ctx);
  if (ctx.method !== "POST" || !id || !action) return null;

  const user = signedIn(ctx);
  assert(user.emailVerifiedAt, 403, "Verify your email address first.");
  const p = await visiblePost(id);

  if (action === "discuss") {
    const { note } = await body(ctx.req, noteSchema);
    await assertAllowedText(note);
    const tooMany = "You have posted a lot. Take a break and try again later.";
    await rateLimit("post:hour:" + user.id, 20, 3600, tooMany);
    await rateLimit("post:day:" + user.id, 60, 86400, tooMany);
    const text = linkPostBody(p, note);
    const post = await db.post.create({
      data: { authorId: user.id, body: text, preview: text.slice(0, 280), visibility: "PUBLIC", published: true, consentConfirmed: true },
      select: { id: true },
    });
    await audit(user.id, "web_post.discuss", post.id, `web=${p.id}`);
    return ok({ id: post.id }, 201);
  }

  if (action === "share") {
    const d = await body(ctx.req, shareSchema);
    const c = await db.community.findFirst({ where: { slug: d.community, removed: false }, select: { id: true, slug: true, name: true } });
    assert(c, 404, "Community not found.");
    const m = await db.communityMember.findUnique({ where: { communityId_userId: { communityId: c.id, userId: user.id } }, select: { status: true } });
    assert(m?.status === "ACTIVE", 403, "Join this community to share in it.");
    await assertAllowedText(d.note);
    await rateLimit(`community-post:${user.id}`, 30, 3600);
    const text = linkPostBody(p, d.note);
    const post = await db.post.create({
      data: { authorId: user.id, body: text, preview: text.slice(0, 280), visibility: "PUBLIC", published: true, consentConfirmed: true, communityId: c.id },
      select: { id: true },
    });
    await audit(user.id, "web_post.share", post.id, `web=${p.id} community=${c.id}`);
    return ok({ id: post.id, community: { slug: c.slug, name: c.name } }, 201);
  }
  return null;
};
