// DB integration: a member's own event picture follows the event's audience, and nobody can use someone else's.
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import type { User } from "@prisma/client";
import sharp from "sharp";

vi.mock("@/lib/security", async (orig) => ({ ...(await orig<typeof import("@/lib/security")>()), checkOrigin: () => {} }));
import { db } from "@/lib/db";
import { HttpError } from "@/lib/security";
import { deleteStoredObjects, readMedia, storeMedia } from "@/lib/storage";
import { eventPictureId, eventPicturePath } from "@/lib/media/event-picture";
import { eventCover } from "@/lib/media/covers";
import { eventsHandler } from "@/lib/discovery/handlers/events";

const TAG = "evp" + Math.random().toString(36).slice(2, 8);
let host: User, other: User, cityId = "", citySlug = "", picture = "", key = "", eventId = "";
const mk = (n: string) => db.user.create({ data: { email: `${TAG}_${n}@example.test`, username: `${TAG}_${n}`, name: n, ageConfirmedAt: new Date(), emailVerifiedAt: new Date() } });
const sees = (u: User | null) => readMedia(picture, u).then(() => 200, (e) => (e as HttpError).status);
const create = async (u: User, imageUrl: string) => {
  const url = new URL("http://localhost/api/events");
  const req = new Request(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ title: `${TAG} night`, category: "social", startsAt: new Date(Date.now() + 86400000).toISOString(), city: citySlug, isFree: true, imageUrl }) });
  try {
    const r = await eventsHandler({ req, method: "POST", path: ["events"], route: "events", url, user: u });
    return { status: r!.status, body: await r!.json() };
  } catch (e) {
    if ((e as Error).name === "ZodError") return { status: 400, body: {} }; // the API route answers these with 400
    if (e instanceof HttpError) return { status: e.status, body: { error: e.message } };
    throw e;
  }
};

beforeAll(async () => {
  [host, other] = [await mk("host"), await mk("other")];
  await db.country.upsert({ where: { code: "XP" }, create: { code: "XP", name: "Picture test", continent: "EU", currency: "EUR" }, update: {} });
  const c = await db.city.create({ data: { slug: TAG, name: TAG, asciiName: TAG, countryCode: "XP", lat: 1, lng: 1, timezone: "Europe/Berlin" } });
  [cityId, citySlug] = [c.id, c.slug];
  const big = await sharp({ create: { width: 2400, height: 1200, channels: 3, background: "#e4004f" } }).jpeg().toBuffer();
  const m = await storeMedia(host, new File([new Uint8Array(big)], "x.jpg"), "event");
  [picture, key] = [m.id, m.key];
});
afterAll(async () => {
  await db.event.deleteMany({ where: { cityId } });
  await db.user.deleteMany({ where: { id: { in: [host.id, other.id] } } });
  await db.city.delete({ where: { id: cityId } });
  await db.country.delete({ where: { code: "XP" } });
  await deleteStoredObjects([key]);
});

it("stores a picture no wider than 1600 and keeps it private until an event uses it", async () => {
  const { buffer } = await readMedia(picture, host);
  expect((await sharp(buffer).metadata()).width).toBe(1600);
  expect(await sees(null)).toBe(403);
  await expect(storeMedia(host, new File(["hello"], "x.jpg"), "event")).rejects.toThrow();
});

it("refuses someone else's picture and accepts your own", async () => {
  expect((await create(other, eventPicturePath(picture))).status).toBe(400);
  expect((await create(host, "/api/account/export")).status).toBe(400);
  const r = await create(host, eventPicturePath(picture));
  expect(r.status).toBe(201);
  eventId = r.body.id;
});

it("follows the event: public for all, 18+ for members, private for guests, gone when unused", async () => {
  expect(await sees(null)).toBe(200);
  const set = (data: object) => db.event.update({ where: { id: eventId }, data });
  await set({ isAdult: true });
  expect([await sees(null), await sees(other)]).toEqual([403, 200]);
  await set({ isAdult: false, visibility: "PRIVATE" });
  expect([await sees(null), await sees(other)]).toEqual([403, 403]);
  await db.eventRsvp.create({ data: { eventId, userId: other.id, status: "GOING", ticketCode: TAG } });
  expect(await sees(other)).toBe(200);
  await set({ visibility: "PUBLIC", status: "PENDING_REVIEW" });
  expect(await sees(null)).toBe(403);
  await set({ status: "PUBLISHED", imageUrl: "" });
  expect([await sees(null), await sees(host)]).toEqual([403, 200]);
});

it("counts as a real picture, not a symbol picture", () => {
  expect(eventCover({ imageUrl: eventPicturePath("cmydfk4gm017zrtpjvpkeh5j0"), category: "social" })).toMatchObject({ ai: false });
  expect(eventPictureId("/api/media/../users")).toBeNull();
});
