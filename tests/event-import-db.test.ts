// DB integration for /events/import: bulk publishing, connected calendars, ownership, disappearing events.
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
const feed = vi.hoisted(() => ({ text: "", fail: "" }));
vi.mock("@/lib/public-fetch", async (original) => {
  const real = await original<typeof import("@/lib/public-fetch")>();
  return { ...real, publicText: async (url: string) => { if (feed.fail) throw new real.PublicFetchError(feed.fail); return { text: feed.text, url }; } };
});
import type { User } from "@prisma/client";
import { ZodError } from "zod";
import { db } from "@/lib/db";
import { HttpError } from "@/lib/security";
import { runSourceNow } from "@/lib/aggregation/pipeline";
import { eventImportHandler } from "@/lib/discovery/handlers/event-import";
import type { Ctx } from "@/lib/discovery/http";

const P = `imp${Date.now().toString(36)}`;
const users: Record<string, User> = {};
const quiet = () => {};
const when = (days: number) => new Date(Math.floor(Date.now() / 86_400_000) * 86_400_000 + days * 86_400_000 + 72_000_000);
const stamp = (d: Date) => d.toISOString().replace(/[-:]|\.\d+/g, "");
const cal = (...names: string[]) => `BEGIN:VCALENDAR\nX-WR-CALNAME:${P} nights\n${names.map((n, i) => `BEGIN:VEVENT\nUID:${n}\nSUMMARY:${P} ${n}\nDTSTART:${stamp(when(i + 3))}\nLOCATION:Dock 7\nEND:VEVENT\n`).join("")}END:VCALENDAR`;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function call(user: User | null, method: "GET" | "POST", path: string, data?: unknown): Promise<{ status: number; data: any }> {
  const url = new URL("http://localhost/api/event-import/" + path);
  const req = new Request(url, method === "POST" ? { method, body: JSON.stringify(data ?? {}), headers: { "content-type": "application/json" } } : {});
  const ctx: Ctx = { req, method, path: url.pathname.slice(5).split("/"), route: url.pathname.slice(5), url, user };
  try {
    const res = await eventImportHandler(ctx);
    return res ? { status: res.status, data: await res.json() } : { status: 0, data: null };
  } catch (e) {
    if (e instanceof HttpError) return { status: e.status, data: { error: e.message } };
    if (e instanceof ZodError) return { status: 400, data: { error: e.message } };
    throw e;
  }
}
const settled = (id: string) => vi.waitFor(async () => expect((await db.importJob.findMany({ where: { sourceId: id } })).every((j) => ["SUCCEEDED", "PARTIAL", "FAILED"].includes(j.status))).toBe(true), { timeout: 15_000, interval: 50 });
const statuses = async (owner = users.owner) => Object.fromEntries((await db.event.findMany({ where: { createdById: owner.id }, select: { title: true, status: true } })).map((e) => [e.title.replace(P + " ", ""), e.status]));

const city = `${P}-city`;
beforeAll(async () => {
  const c = (await db.country.findFirst({ select: { code: true } })) ?? (await db.country.create({ data: { code: "ZZ", name: P }, select: { code: true } }));
  await db.city.create({ data: { slug: city, name: P, asciiName: P, countryCode: c.code, lat: 37.98, lng: 23.72, timezone: "Europe/Athens" } });
  for (const n of ["owner", "other", "bulk", "guest"]) users[n] = await db.user.create({ data: { email: `${P}-${n}@example.test`, username: `${P}_${n}`, name: n, ageConfirmedAt: new Date() } });
});
afterAll(async () => {
  const ids = Object.values(users).map((u) => u.id);
  await db.dataSource.deleteMany({ where: { ownerId: { in: ids } } });
  await db.event.deleteMany({ where: { city: { slug: city } } });
  await db.venue.deleteMany({ where: { city: { slug: city } } });
  await db.notification.deleteMany({ where: { type: "event.feed", createdAt: { gt: new Date(Date.now() - 600_000) } } });
  await db.user.deleteMany({ where: { id: { in: ids } } });
  await db.city.deleteMany({ where: { slug: city } });
  await db.$disconnect();
});

describe("many events at once", () => {
  const row = (title: string, extra = {}) => ({ title: `${P} ${title}`, startsAt: when(5).toISOString(), category: "social", price: "10", ...extra });
  it("needs an account and the publishing right", async () => {
    expect((await call(null, "POST", "preview", { text: "x", city, category: "social" })).status).toBe(401);
    expect((await call(users.bulk, "POST", "events", { city, rows: [row("a")], rights: false })).status).toBe(400);
  });
  it("publishes the rows once, under a new organiser page", async () => {
    const body = { city, rights: true, newOrganizer: { name: `${P} Guide` }, rows: [row("one"), row("two", { price: "free" })] };
    const first = await call(users.bulk, "POST", "events", body);
    expect(first).toMatchObject({ status: 201, data: { created: 2, skipped: 0, pending: 0 } });
    expect(await call(users.bulk, "POST", "events", { ...body, newOrganizer: null })).toMatchObject({ status: 201, data: { created: 0, skipped: 2, events: [] } });
    const made = await db.event.findMany({ where: { createdById: users.bulk.id }, include: { organizer: true }, orderBy: { title: "asc" } });
    // The answer names the new events, so the organiser can open each one.
    const answered = (first.data as { events: { slug: string; live: boolean }[] }).events;
    expect(answered.map((e) => e.live)).toEqual([true, true]);
    expect(answered.map((e) => e.slug).sort()).toEqual(made.map((e) => e.slug).sort());
    expect(made.map((e) => [e.priceMinCents, e.isFree, e.organizer?.name, e.timezone])).toEqual([[1000, false, `${P} Guide`, "Europe/Athens"], [null, true, `${P} Guide`, "Europe/Athens"]]);
  });
  it("holds adult events for review and refuses someone else's organiser page", async () => {
    expect(await call(users.bulk, "POST", "events", { city, rights: true, isAdult: true, rows: [row("late")] })).toMatchObject({ data: { created: 1, pending: 1, events: [{ live: false }] } });
    const org = await db.organizer.findFirstOrThrow({ where: { ownerId: users.bulk.id } });
    expect((await call(users.other, "POST", "events", { city, rights: true, organizerId: org.id, rows: [row("fake")] })).status).toBe(403);
  });
});

describe("connected calendar", () => {
  let id = "";
  let key = "";
  const input = { url: "webcal://calendar.example.com/a.ics", city, category: "social", rights: true };
  it("connects, lists the events as the member's own and adds no places", async () => {
    feed.text = cal("one", "two");
    const r = await call(users.owner, "POST", "feeds", input);
    expect(r).toMatchObject({ status: 201, data: { name: `${P} nights`, events: 2 } });
    id = r.data.id;
    await settled(id);
    key = (await db.dataSource.findUniqueOrThrow({ where: { id } })).key;
    expect(await statuses()).toEqual({ one: "PUBLISHED", two: "PUBLISHED" });
    expect(await db.venue.count({ where: { city: { slug: city } } })).toBe(0);
    expect((await call(users.owner, "POST", "feeds", input)).status).toBe(409);
    expect((await call(users.owner, "GET", "feeds")).data.items).toMatchObject([{ events: 2, enabled: true, city: { slug: city } }]);
  });
  it("cancels what left the calendar, tells the guests, and brings it back", async () => {
    const two = await db.event.findFirstOrThrow({ where: { title: `${P} two`, createdById: users.owner.id } });
    await db.eventRsvp.create({ data: { eventId: two.id, userId: users.guest.id, status: "GOING", ticketCode: `${P}T` } });
    feed.text = cal("one");
    await runSourceNow(key, {}, null, quiet);
    expect(await statuses()).toEqual({ one: "PUBLISHED", two: "CANCELED" });
    expect(await db.notification.count({ where: { userId: users.guest.id, type: "event.canceled" } })).toBe(1);
    feed.text = cal("one", "two");
    await runSourceNow(key, {}, null, quiet);
    expect(await statuses()).toEqual({ one: "PUBLISHED", two: "PUBLISHED" });
  });
  it("keeps the events and tells the owner once when the link stops working", async () => {
    feed.fail = "The website took too long to answer.";
    await runSourceNow(key, {}, null, quiet);
    await runSourceNow(key, {}, null, quiet);
    feed.fail = "";
    expect(await statuses()).toEqual({ one: "PUBLISHED", two: "PUBLISHED" });
    expect(await db.notification.count({ where: { userId: users.owner.id, type: "event.feed_failed" } })).toBe(1);
  });
  it("only its owner can change it, and a pause by staff stays", async () => {
    expect((await call(users.other, "POST", `feeds/${id}/pause`)).status).toBe(404);
    expect((await call(users.owner, "POST", `feeds/${id}/pause`)).status).toBe(200);
    expect((await call(users.owner, "POST", `feeds/${id}/resume`)).status).toBe(200);
    await settled(id);
    await db.dataSource.update({ where: { id }, data: { enabled: false } });
    expect((await call(users.owner, "POST", `feeds/${id}/resume`)).status).toBe(403);
  });
  it("removes the calendar and cancels its events when asked", async () => {
    expect((await call(users.owner, "POST", `feeds/${id}/remove`, { events: "cancel" })).status).toBe(200);
    expect(await statuses()).toEqual({ one: "CANCELED", two: "CANCELED" });
    expect(await db.dataSource.count({ where: { id } })).toBe(0);
  });
});
