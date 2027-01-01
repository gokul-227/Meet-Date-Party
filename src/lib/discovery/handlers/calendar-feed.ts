import { db } from "@/lib/db";
import { recordEvent } from "@/lib/analytics/server";
import { assert, hash, token } from "@/lib/security";
import { visiblePeer } from "../chat-access";
import { buildCalendar } from "../events-ics";
import { validRrule } from "../events-rules";
import { ok, signedIn, type Handler } from "../http";

export const calendarFeed: Handler = async ctx => {
  if (ctx.method === "GET" && ctx.route === "calendar-feed/events.ics") {
    const raw = ctx.url.searchParams.get("token") ?? "";
    assert(/^[a-f0-9]{64}$/.test(raw), 404, "Calendar unavailable.");
    const feed = await db.calendarFeed.findUnique({
      where: { tokenHash: hash(raw), user: { suspended: false, deletedAt: null } },
      select: { userId: true },
    });
    assert(feed, 404, "Calendar unavailable.");
    const rows = await db.eventRsvp.findMany({
      where: {
        userId: feed.userId, status: "GOING",
        event: {
          visibility: "PUBLIC", isAdult: false, status: { in: ["PUBLISHED", "CANCELED"] },
          OR: [{ createdById: null }, { createdBy: visiblePeer(feed.userId) }],
        },
      },
      select: { event: { select: {
        id: true, title: true, startsAt: true, endsAt: true, updatedAt: true, timezone: true,
        status: true, calendarSequence: true, recurrence: true, exclusions: { select: { day: true } },
      } } },
      orderBy: { eventId: "asc" },
    });
    const text = buildCalendar(rows.map(({ event: e }) => ({
      ...e, sequence: e.calendarSequence, description: "", location: "", url: "",
      recurrence: validRrule(e.recurrence) ? e.recurrence : "",
      skipped: e.exclusions.map(x => x.day.toISOString().slice(0, 10)),
    })));
    return new Response(text, { headers: {
      "Content-Type": "text/calendar; charset=utf-8", "Cache-Control": "private, no-store",
      "Referrer-Policy": "no-referrer", "X-Robots-Tag": "noindex",
    } });
  }
  const { id: userId } = signedIn(ctx);
  if (ctx.method === "GET" && ctx.route === "calendar-feed") {
    return ok({ active: !!await db.calendarFeed.findUnique({ where: { userId }, select: { userId: true } }) });
  }
  if (ctx.method !== "POST") return null;
  if (ctx.route === "calendar-feed/revoke") {
    await db.calendarFeed.deleteMany({ where: { userId } });
    return ok({ active: false });
  }
  if (ctx.route !== "calendar-feed/create") return null;
  const raw = token();
  const tokenHash = hash(raw);
  await db.calendarFeed.upsert({ where: { userId }, create: { userId, tokenHash }, update: { tokenHash } });
  await recordEvent("integration_used", { userId, props: { integration: "calendar_feed", action: "created" }, req: ctx.req });
  return Response.json({ path: "/api/calendar-feed/events.ics?token=" + raw }, { headers: { "Cache-Control": "no-store" } });
};
