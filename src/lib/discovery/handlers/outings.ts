import { can } from "@/lib/admin/permissions";
import { recordOnce } from "@/lib/analytics/server";
import { assertAllowedText } from "../admin-moderation";
// Go Out Together (PART 10): outings, membership state machine, outing chats and "find someone to go with".
// Consent everywhere: only opted-in people are listed, blocks apply both ways, location is city-level only.
import { z } from "zod";
import type { Prisma, User } from "@prisma/client";
import { db } from "@/lib/db";
import { HttpError, assert, peopleReadAllowed, rateLimit } from "@/lib/security";
import { type Ctx, type Handler, ok, body, signedIn, q, idSchema } from "../http";
import { blockedIds, isBlockedPair, notify, notifyOnce, syncConversation, userCardSelect, visibleEvent, socialOutingWhere, emptyProfile } from "../social-core";
import {
  OUTING_KINDS,
  compatibility,
  filterPeople,
  memberTransition,
  outingOver,
  outingStatusFor,
  type MemberAction,
  type MemberStatus,
  type OutingStatus,
} from "../social-logic";

const outingInclude = {
  host: { select: { ...userCardSelect, suspended: true } },
  city: { select: { slug: true, name: true, timezone: true } },
  event: { select: { id: true, slug: true, title: true, startsAt: true, category: true, imageUrl: true } },
  venue: { select: { id: true, slug: true, name: true } },
  members: { include: { user: { select: { ...userCardSelect, suspended: true } } }, orderBy: { createdAt: "asc" as const } },
} satisfies Prisma.OutingInclude;
type OutingFull = Prisma.OutingGetPayload<{ include: typeof outingInclude }>;

const ANONYMOUS_HOST = { id: "", name: "A member", username: "", avatarId: null };

const card = (u: { id: string; name: string; username: string; avatarId: string | null }) => ({ id: u.id, name: u.name, username: u.username, avatarId: u.avatarId });

function present(o: OutingFull, viewer: User | null, blocked: Set<string>) {
  const isHost = viewer?.id === o.hostId;
  const mine = viewer ? o.members.find((m) => m.userId === viewer.id) : undefined;
  // Suspended or deleted accounts disappear from every list at once, like blocked ones.
  const shown = (m: OutingFull["members"][number]) => !blocked.has(m.userId) && !m.user.suspended;
  const accepted = o.members.filter((m) => m.status === "ACCEPTED" && shown(m));
  return {
    id: o.id,
    kind: o.kind,
    title: o.title,
    description: o.description,
    startsAt: o.startsAt,
    maxSize: o.maxSize,
    status: o.status,
    visibility: o.visibility,
    // Names and photos are for members. Visitors without an account see how many are going, not who.
    host: viewer ? card(o.host) : ANONYMOUS_HOST,
    city: o.city,
    event: o.event,
    venue: o.venue,
    size: 1 + o.members.filter((m) => m.status === "ACCEPTED").length,
    members: viewer ? accepted.map((m) => ({ user: card(m.user), status: m.status })) : [],
    // Pending requests and invitations are only visible to the host.
    pending: isHost
      ? o.members.filter((m) => shown(m) && ["REQUESTED", "INVITED"].includes(m.status)).map((m) => ({ user: card(m.user), status: m.status, message: m.message, at: m.updatedAt }))
      : [],
    isHost,
    myStatus: isHost ? "HOST" : (mine?.status ?? null),
    conversationId: isHost || mine?.status === "ACCEPTED" ? o.conversationId : null,
  };
}

async function loadOuting(id: string) {
  const o = await db.outing.findUnique({ where: { id }, include: outingInclude });
  if (!o) throw new HttpError(404, "Outing not found.");
  return o;
}

/** Can the viewer see this outing at all? */
async function canSee(o: OutingFull, viewer: User | null) {
  if (viewer?.role === "ADMIN" || viewer?.id === o.hostId) return true;
  if (o.host.suspended) return false;
  if (viewer && (await isBlockedPair(viewer.id, o.hostId))) return false;
  if (o.visibility === "PUBLIC" && o.status !== "CANCELED") return true;
  return !!viewer && o.members.some((m) => m.userId === viewer.id && ["ACCEPTED", "INVITED", "REQUESTED"].includes(m.status));
}

/** Recomputes OPEN/FULL and keeps the outing chat exactly = host + accepted members. */
async function resync(outingId: string, tx: Prisma.TransactionClient = db) {
  const o = await tx.outing.findUniqueOrThrow({ where: { id: outingId }, include: { members: { where: { status: "ACCEPTED" } } } });
  const status = outingStatusFor(o.status as OutingStatus, 1 + o.members.length, o.maxSize);
  const conversationId = await syncConversation({
    id: o.conversationId,
    kind: "OUTING",
    contextId: o.id,
    title: o.title,
    userIds: o.status === "CANCELED" ? [] : [o.hostId, ...o.members.map((m) => m.userId)],
    exact: true,
  }, tx);
  await tx.outing.update({ where: { id: o.id }, data: { status, conversationId } });
  return status;
}

const createSchema = z.object({
  kind: z.enum(OUTING_KINDS),
  title: z.string().trim().min(3).max(120),
  description: z.string().trim().max(2000).default(""),
  citySlug: z.string().min(1).max(120).optional(),
  eventId: idSchema.optional().nullable(),
  venueId: idSchema.optional().nullable(),
  startsAt: z.coerce.date(),
  maxSize: z.coerce.number().int().min(2).max(50).default(4),
  visibility: z.enum(["PUBLIC", "INVITE_ONLY"]).default("PUBLIC"),
});

async function createOuting(user: User, data: z.infer<typeof createSchema>) {
  await rateLimit(`outing-create:${user.id}`, 20, 3600);
  await assertAllowedText(data.title, data.description);
  assert(data.startsAt.getTime() > Date.now() - 60 * 60 * 1000, 400, "Pick a time in the future.");
  let cityId: string | undefined;
  if (data.eventId) {
    const ev = await visibleEvent(data.eventId, user);
    assert(ev, 404, "Event not found.");
    cityId = ev.cityId;
  }
  if (data.venueId) {
    const v = await db.venue.findUnique({ where: { id: data.venueId }, select: { cityId: true } });
    assert(v, 404, "Venue not found.");
    cityId ??= v.cityId;
  }
  if (data.citySlug) {
    const c = await db.city.findUnique({ where: { slug: data.citySlug }, select: { id: true } });
    assert(c, 400, "Unknown city.");
    cityId = data.eventId ? cityId : c.id;
  }
  assert(cityId, 400, "Choose a city, event or venue.");
  const o = await db.outing.create({
    data: {
      hostId: user.id,
      kind: data.kind,
      title: data.title,
      description: data.description,
      cityId,
      eventId: data.eventId ?? null,
      venueId: data.venueId ?? null,
      startsAt: data.startsAt,
      maxSize: data.maxSize,
      visibility: data.visibility,
    },
  });
  await resync(o.id);
  await recordOnce("first_value_reached", user.id, { props: { value: "outing_created" } });
  return o;
}

/** Applies a membership action for `subjectId` performed by `actor`. */
async function act(initial: OutingFull, actor: User, subjectId: string, action: MemberAction, message = "") {
  const { o, next, current, isHost } = await db.$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM "Outing" WHERE id = ${initial.id} FOR UPDATE`;
    const o = await tx.outing.findUniqueOrThrow({ where: { id: initial.id }, include: outingInclude });
    const isHost = actor.id === o.hostId;
    assert(subjectId !== o.hostId, 400, "The host is always in the outing.");
    if (action !== "leave" && action !== "remove" && !isHost) assert(!(await isBlockedPair(subjectId, o.hostId, tx)), 403, "Not available.");
    if (isHost && subjectId !== actor.id) assert(!(await isBlockedPair(actor.id, subjectId, tx)), 403, "Not available.");
    const current = o.members.find((m) => m.userId === subjectId);
    let next: MemberStatus;
    try {
      next = memberTransition((current?.status as MemberStatus) ?? null, action, {
        outingStatus: o.status as OutingStatus,
        actorIsHost: isHost,
        actorIsMember: actor.id === subjectId,
        over: outingOver(o.startsAt),
      });
    } catch (e) {
      throw new HttpError(409, (e as Error).message);
    }
    if (next === "ACCEPTED") {
      const acceptedNow = 1 + o.members.filter((m) => m.status === "ACCEPTED").length;
      assert(acceptedNow < o.maxSize, 409, "This outing is full.");
    }
    await tx.outingMember.upsert({
      where: { outingId_userId: { outingId: o.id, userId: subjectId } },
      create: { outingId: o.id, userId: subjectId, status: next, message: message.slice(0, 500) },
      update: { status: next, ...(message ? { message: message.slice(0, 500) } : {}) },
    });
    await resync(o.id, tx);
    return { o, next, current, isHost };
  });
  const href = `/outings/${o.id}`;
  if (next === "REQUESTED") await notifyOnce(o.hostId, "outing", `${actor.name} asked to join "${o.title}".`, href, undefined, actor.id);
  if (next === "INVITED") await notifyOnce(subjectId, "outing", `${actor.name} invited you to "${o.title}".`, href, undefined, actor.id);
  if (next === "ACCEPTED" && isHost) await notify(subjectId, "outing", `You're in! ${actor.name} accepted you for "${o.title}".`, href);
  if (next === "ACCEPTED" && !isHost) await notify(o.hostId, "outing", `${actor.name} joined "${o.title}".`, href);
  if (next === "ACCEPTED") await recordOnce("first_value_reached", subjectId, { props: { value: "outing_joined" } });
  if (next === "DECLINED" && isHost) await notify(subjectId, "outing", `Your request for "${o.title}" was declined.`, "/go-together");
  if (next === "LEFT" && current?.status === "ACCEPTED") await notify(o.hostId, "outing", `${actor.name} left "${o.title}".`, href);
  return next;
}

function dateRange(ctx: Ctx): { gte: Date; lt?: Date } {
  const d = q(ctx, "date");
  const now = new Date();
  if (d === "today" || d === "tonight") {
    const end = new Date(now);
    end.setHours(30, 0, 0, 0); // until 6am tomorrow (local server time; a night out runs past midnight)
    return { gte: new Date(now.getTime() - 3 * 3600_000), lt: end };
  }
  if (d === "weekend") return weekend(now);
  if (d && /^\d{4}-\d{2}-\d{2}$/.test(d)) {
    const s = new Date(d + "T00:00:00");
    return { gte: s, lt: new Date(s.getTime() + 30 * 3600_000) };
  }
  return { gte: new Date(now.getTime() - 3 * 3600_000) };
}
function weekend(now: Date) {
  const s = new Date(now);
  const day = s.getDay(); // 0 Sun .. 6 Sat
  if (day !== 0 && day !== 6 && !(day === 5 && s.getHours() >= 17)) {
    s.setDate(s.getDate() + ((5 - day + 7) % 7));
    s.setHours(17, 0, 0, 0);
  }
  const e = new Date(s);
  e.setDate(e.getDate() + ((1 - e.getDay() + 7) % 7 || 7));
  e.setHours(6, 0, 0, 0);
  return { gte: s < now ? new Date(now.getTime() - 3 * 3600_000) : s, lt: e };
}

async function listOutings(ctx: Ctx, extra: Prisma.OutingWhereInput = {}) {
  const blocked = await blockedIds(ctx.user?.id);
  const where: Prisma.OutingWhereInput = {
    visibility: "PUBLIC",
    status: { in: ["OPEN", "FULL"] },
    startsAt: dateRange(ctx),
    hostId: { notIn: [...blocked] },
    ...socialOutingWhere(ctx.user),
    ...extra,
  };
  const city = q(ctx, "city");
  if (city) where.city = { slug: city };
  const eventId = q(ctx, "eventId");
  if (eventId) where.eventId = eventId;
  const kind = q(ctx, "kind");
  if (kind && (OUTING_KINDS as readonly string[]).includes(kind)) where.kind = kind as (typeof OUTING_KINDS)[number];
  const rows = await db.outing.findMany({ where, include: outingInclude, orderBy: { startsAt: "asc" }, take: 60 });
  return rows.map(o => present(o, ctx.user, blocked));
}

/** Compatible people for an event: opted-in + looking for company, or hosting an open outing for it. */
async function companionsForEvent(ctx: Ctx, eventId: string) {
  const me = ctx.user;
  if (me && !(await peopleReadAllowed(me.id))) return [];
  const blocked = await blockedIds(me?.id);
  const myProfile = me ? ((await db.userProfile.findUnique({ where: { userId: me.id } })) ?? emptyProfile) : emptyProfile;
  const rsvps = await db.eventRsvp.findMany({
    where: {
      eventId,
      lookingForCompany: true,
      status: { in: ["GOING", "INTERESTED"] },
      user: { suspended: false, profile: { is: { showInGoTogether: true } } },
    },
    include: { user: { select: { ...userCardSelect, suspended: true, profile: true } } },
    take: 200,
  });
  const hosts = await db.outing.findMany({
    where: { eventId, status: "OPEN", visibility: "PUBLIC", host: { suspended: false } },
    include: { host: { select: { ...userCardSelect, suspended: true, profile: true } } },
    take: 100,
  });
  const people = new Map<string, { id: string; suspended: boolean; user: { id: string; name: string; username: string; avatarId: string | null }; profile: NonNullable<(typeof rsvps)[number]["user"]["profile"]> | null; lookingForCompany: boolean; outingId: string | null }>();
  for (const r of rsvps)
    people.set(r.userId, { id: r.userId, suspended: r.user.suspended, user: pick(r.user), profile: r.user.profile, lookingForCompany: true, outingId: null });
  for (const o of hosts) {
    const p = people.get(o.hostId) ?? { id: o.hostId, suspended: o.host.suspended, user: pick(o.host), profile: o.host.profile, lookingForCompany: false, outingId: null };
    p.outingId = o.id;
    people.set(o.hostId, p);
  }
  const visible = filterPeople(me?.id ?? null, blocked, [...people.values()]);
  return visible
    .map((p) => {
      const prof = p.profile ?? { ...emptyProfile, headline: "", showInGoTogether: false };
      const compat = compatibility(myProfile, prof);
      return {
        user: p.user,
        headline: prof.headline ?? "",
        // Only opted-in profiles reveal interests; hosts who did not opt in show only their outing.
        interests: p.profile?.showInGoTogether ? prof.interests.slice(0, 8) : [],
        intents: p.profile?.showInGoTogether ? prof.intents : [],
        lookingForCompany: p.lookingForCompany,
        outingId: p.outingId,
        score: compat.score,
        reasons: compat.reasons,
      };
    })
    .sort((a, b) => b.score - a.score);
}
const pick = (u: { id: string; name: string; username: string; avatarId: string | null }) => ({ id: u.id, name: u.name, username: u.username, avatarId: u.avatarId });

async function peopleInCity(ctx: Ctx, cityId: string) {
  const me = ctx.user;
  if (!me || !(await peopleReadAllowed(me.id))) return [];
  const blocked = await blockedIds(me.id);
  const myProfile = (await db.userProfile.findUnique({ where: { userId: me.id } })) ?? emptyProfile;
  const rows = await db.userProfile.findMany({
    where: { homeCityId: cityId, showInGoTogether: true, intents: { has: "EVENT_COMPANION" }, user: { suspended: false } },
    include: { user: { select: { ...userCardSelect, suspended: true } } },
    take: 200,
    orderBy: { updatedAt: "desc" },
  });
  return filterPeople(
    me.id,
    blocked,
    rows.map((r) => ({ id: r.userId, suspended: r.user.suspended, r })),
  )
    .map(({ r }) => {
      const c = compatibility(myProfile, r);
      return { user: pick(r.user), headline: r.headline, interests: r.interests.slice(0, 8), intents: r.intents, score: c.score, reasons: c.reasons };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 30);
}

export const outingsHandler: Handler = async (ctx) => {
  const [head, a, b] = ctx.path;
  if (head === "go-together") return goTogether(ctx);
  if (head !== "outings") return null;

  if (!a) {
    if (ctx.method === "GET") return ok({ items: await listOutings(ctx) });
    const user = signedIn(ctx);
    const o = await createOuting(user, await body(ctx.req, createSchema));
    return ok({ id: o.id }, 201);
  }
  if (a === "mine" && ctx.method === "GET") {
    const user = signedIn(ctx);
    const rows = await db.outing.findMany({
      where: { ...socialOutingWhere(user), OR: [{ hostId: user.id }, { members: { some: { userId: user.id, status: { in: ["ACCEPTED", "REQUESTED", "INVITED"] } } } }], startsAt: { gte: new Date(Date.now() - 86400_000) } },
      include: outingInclude,
      orderBy: { startsAt: "asc" },
      take: 100,
    });
    const blocked = await blockedIds(user.id);
    return ok({ items: rows.map((o) => present(o, user, blocked)) });
  }

  const o = await loadOuting(a);
  if (!(await canSee(o, ctx.user))) throw new HttpError(404, "Outing not found.");
  if (o.eventId && !(await visibleEvent(o.eventId, ctx.user)) && ctx.user?.id !== o.hostId) throw new HttpError(404, "Outing not found.");
  if (!b && ctx.method === "GET") return ok(present(o, ctx.user, await blockedIds(ctx.user?.id)));
  if (ctx.method !== "POST") return null;
  const user = signedIn(ctx);
  await rateLimit(`outing-act:${user.id}`, 120, 3600);
  const isHost = user.id === o.hostId;

  if (b === "update") {
    assert(isHost, 403, "Only the host can edit this outing.");
    const d = await body(ctx.req, createSchema.partial().pick({ title: true, description: true, startsAt: true, maxSize: true, visibility: true }));
    await assertAllowedText(d.title, d.description);
    await db.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM "Outing" WHERE id = ${o.id} FOR UPDATE`;
      if (d.maxSize !== undefined) {
        const acc = 1 + await tx.outingMember.count({ where: { outingId: o.id, status: "ACCEPTED" } });
        assert(d.maxSize >= acc, 400, `There are already ${acc} people in this outing.`);
      }
      await tx.outing.update({ where: { id: o.id }, data: d });
      await resync(o.id, tx);
    });
    return ok({ ok: true });
  }
  if (b === "cancel") {
    assert(isHost || can(user, "content.moderate"), 403, "Only the host can cancel.");
    assert(o.status !== "CANCELED", 409, "Already canceled.");
    await db.outing.update({ where: { id: o.id }, data: { status: "CANCELED" } });
    await resync(o.id);
    for (const m of o.members.filter((m) => ["ACCEPTED", "REQUESTED", "INVITED"].includes(m.status)))
      await notify(m.userId, "outing", `"${o.title}" was canceled by the host.`, `/outings/${o.id}`);
    return ok({ ok: true });
  }
  if (b === "request") {
    const { message } = await body(ctx.req, z.object({ message: z.string().trim().max(500).default("") }));
    await assertAllowedText(message);
    const status = await act(o, user, user.id, "request", message);
    return ok({ status });
  }
  if (b === "respond") {
    const d = await body(ctx.req, z.object({ userId: idSchema, action: z.enum(["accept", "decline"]) }));
    assert(isHost, 403, "Only the host can respond to requests.");
    return ok({ status: await act(o, user, d.userId, d.action) });
  }
  if (b === "invitation") {
    const d = await body(ctx.req, z.object({ action: z.enum(["accept", "decline"]) }));
    return ok({ status: await act(o, user, user.id, d.action) });
  }
  if (b === "invite") {
    const d = await body(ctx.req, z.object({ username: z.string().trim().toLowerCase().min(1).max(40) }));
    assert(isHost, 403, "Only the host can invite.");
    await rateLimit(`outing-invite:${user.id}`, 40, 86400, "You have sent the maximum number of invitations for today. Try again tomorrow.");
    const target = await db.user.findUnique({ where: { username: d.username } });
    assert(target && !target.suspended && target.id !== user.id, 404, "User not found.");
    return ok({ status: await act(o, user, target.id, "invite") });
  }
  if (b === "leave") return ok({ status: await act(o, user, user.id, "leave") });
  if (b === "remove") {
    const d = await body(ctx.req, z.object({ userId: idSchema }));
    return ok({ status: await act(o, user, d.userId, "remove") });
  }
  return null;
};

async function goTogether(ctx: Ctx): Promise<Response | null> {
  const [, a, b] = ctx.path;
  if (ctx.method === "GET" && a === "event" && b) {
    const ev = await visibleEvent(b, ctx.user);
    assert(ev, 404, "Event not found.");
    const [people, outings, lookingCount] = await Promise.all([
      ctx.user ? companionsForEvent(ctx, ev.id) : Promise.resolve([]),
      listOutings(ctx, { eventId: ev.id, startsAt: undefined }),
      db.eventRsvp.count({ where: { eventId: ev.id, lookingForCompany: true, status: { in: ["GOING", "INTERESTED"] } } }),
    ]);
    const myRsvp = ctx.user ? await db.eventRsvp.findUnique({ where: { eventId_userId: { eventId: ev.id, userId: ctx.user.id } }, select: { status: true, lookingForCompany: true } }) : null;
    const myProfile = ctx.user ? await db.userProfile.findUnique({ where: { userId: ctx.user.id }, select: { showInGoTogether: true } }) : null;
    return ok({
      event: ev,
      lookingCount,
      people,
      outings,
      me: ctx.user ? { rsvp: myRsvp, optedIn: !!myProfile?.showInGoTogether } : null,
      signInRequired: !ctx.user,
    });
  }
  if (ctx.method === "GET" && a === "city" && b) {
    const city = await db.city.findUnique({ where: { slug: b }, select: { id: true, slug: true, name: true, timezone: true } });
    assert(city, 404, "City not found.");
    const tonightCtx = { ...ctx, url: new URL(ctx.url) };
    tonightCtx.url.searchParams.set("date", "tonight");
    tonightCtx.url.searchParams.set("city", city.slug);
    const weekendCtx = { ...ctx, url: new URL(ctx.url) };
    weekendCtx.url.searchParams.set("date", "weekend");
    weekendCtx.url.searchParams.set("city", city.slug);
    const [tonight, thisWeekend, people] = await Promise.all([listOutings(tonightCtx), listOutings(weekendCtx), peopleInCity(ctx, city.id)]);
    return ok({ city, tonight, weekend: thisWeekend, people, signInRequired: !ctx.user });
  }
  if (ctx.method === "GET" && a === "mine") {
    const user = signedIn(ctx);
    const blocked = await blockedIds(user.id);
    const [requests, invites, incoming] = await Promise.all([
      db.outingMember.findMany({ where: { userId: user.id, status: "REQUESTED" }, include: { outing: { include: outingInclude } }, orderBy: { updatedAt: "desc" }, take: 50 }),
      db.outingMember.findMany({ where: { userId: user.id, status: "INVITED" }, include: { outing: { include: outingInclude } }, orderBy: { updatedAt: "desc" }, take: 50 }),
      db.outingMember.findMany({
        where: { status: "REQUESTED", outing: { hostId: user.id, status: { in: ["OPEN", "FULL"] } }, userId: { notIn: [...blocked] }, user: { suspended: false } },
        include: { user: { select: userCardSelect }, outing: { select: { id: true, title: true, startsAt: true } } },
        orderBy: { updatedAt: "desc" },
        take: 50,
      }),
    ]);
    const live = (o: OutingFull) => o.status !== "CANCELED" && !blocked.has(o.hostId);
    return ok({
      requests: requests.filter((m) => live(m.outing)).map((m) => present(m.outing, user, blocked)),
      invites: invites.filter((m) => live(m.outing)).map((m) => present(m.outing, user, blocked)),
      incoming: incoming.map((m) => ({ user: m.user, message: m.message, outing: m.outing, at: m.updatedAt })),
    });
  }
  if (ctx.method === "POST" && a === "request") {
    // "Go together" request for an event: join the target's open companion outing, or create one and invite them.
    const user = signedIn(ctx);
    const d = await body(ctx.req, z.object({ eventId: idSchema, userId: idSchema.optional(), message: z.string().trim().max(500).default("") }));
    const ev = await visibleEvent(d.eventId, user);
    assert(ev, 404, "Event not found.");
    await rateLimit(`go-together:${user.id}`, 30, 3600);
    if (d.userId) {
      assert(d.userId !== user.id, 400, "You cannot send a request to yourself.");
      assert(!(await isBlockedPair(user.id, d.userId)), 404, "User not found.");
      const target = await db.user.findUnique({ where: { id: d.userId }, include: { profile: true } });
      assert(target && !target.suspended, 404, "User not found.");
      const theirs = await db.outing.findFirst({ where: { hostId: target.id, eventId: ev.id, status: "OPEN", visibility: "PUBLIC" }, include: outingInclude });
      if (theirs) return ok({ outingId: theirs.id, status: await act(theirs, user, user.id, "request", d.message) });
      // Consent: you can only invite people who opted in and said they are looking for company.
      const rsvp = await db.eventRsvp.findUnique({ where: { eventId_userId: { eventId: ev.id, userId: target.id } } });
      assert(target.profile?.showInGoTogether && rsvp?.lookingForCompany && ["GOING", "INTERESTED"].includes(rsvp.status), 403, "This person is not looking for company for this event.");
    }
    let mine = await db.outing.findFirst({ where: { hostId: user.id, eventId: ev.id, kind: "EVENT_COMPANION", status: { in: ["OPEN", "FULL"] } } });
    mine ??= await createOuting(user, {
      kind: "EVENT_COMPANION",
      title: `Going to ${ev.title}`.slice(0, 120),
      description: d.message,
      eventId: ev.id,
      startsAt: ev.startsAt,
      maxSize: 4,
      visibility: "PUBLIC",
    });
    if (d.userId) {
      const full = await loadOuting(mine.id);
      const status = await act(full, user, d.userId, "invite", d.message);
      return ok({ outingId: mine.id, status });
    }
    return ok({ outingId: mine.id, status: "HOST" });
  }
  return null;
}
