// DB integration: a member sets up a creator page in one go, cover picture included, and nobody can borrow that cover.
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import type { User } from "@prisma/client";
import sharp from "sharp";

let token = "";
vi.mock("next/headers", () => ({ cookies: async () => ({ get: (n: string) => (n === "fo_session" && token ? { value: token } : undefined), set: () => {}, delete: () => {} }), headers: async () => new Headers() }));
vi.mock("@/lib/security", async (orig) => ({ ...(await orig<typeof import("@/lib/security")>()), checkOrigin: () => {} }));
import { db } from "@/lib/db";
import { hash } from "@/lib/security";
import { deleteStoredObjects } from "@/lib/storage";
import { POST } from "@/app/api/[...path]/route";

const TAG = "crs" + Math.random().toString(36).slice(2, 8);
let member: User, other: User, coverId = "";
const mk = (n: string) => db.user.create({ data: { email: `${TAG}_${n}@example.test`, username: `${TAG}_${n}`, name: `${n} Example`, ageConfirmedAt: new Date(), emailVerifiedAt: new Date() } });
const as = async (u: User) => {
  token = TAG + u.id;
  await db.session.upsert({ where: { tokenHash: hash(token) }, create: { tokenHash: hash(token), userId: u.id, expiresAt: new Date(Date.now() + 3600_000) }, update: {} });
};
const call = (path: string, body: BodyInit, type?: string) =>
  POST(new Request("http://localhost/api/" + path, { method: "POST", headers: type ? { "content-type": type } : {}, body }), { params: Promise.resolve({ path: path.split("/") }) });
const profile = (cover: string | null) =>
  call("creator/profile", JSON.stringify({ bio: "Night walks.", category: "Photography", location: "Lisbon", website: "", monthlyPriceCents: 0, consent: true, coverId: cover }), "application/json");

beforeAll(async () => {
  [member, other] = [await mk("member"), await mk("other")];
});
afterAll(async () => {
  const media = await db.media.findMany({ where: { ownerId: { in: [member.id, other.id] } } });
  await db.creatorProfile.deleteMany({ where: { userId: { in: [member.id, other.id] } } });
  await db.user.deleteMany({ where: { id: { in: [member.id, other.id] } } });
  await deleteStoredObjects(media.map((m) => m.key));
});

it("lets a member who is not a creator yet upload a cover and save the page with it", async () => {
  await as(member);
  const form = new FormData();
  form.set("purpose", "cover");
  form.set("file", new File([new Uint8Array(await sharp({ create: { width: 1200, height: 600, channels: 3, background: "#5b21d9" } }).jpeg().toBuffer())], "cover.jpg", { type: "image/jpeg" }));
  const up = await call("uploads", form);
  expect(up.status).toBe(201);
  coverId = (await up.json()).id;
  expect((await profile(coverId)).status).toBe(200);
  const saved = await db.user.findUniqueOrThrow({ where: { id: member.id }, include: { creator: true } });
  expect(saved.role).toBe("CREATOR");
  expect(saved.creator?.coverId).toBe(coverId);
});

it("refuses someone else's cover", async () => {
  await as(other);
  expect((await profile(coverId)).status).toBe(400);
  expect(await db.creatorProfile.findUnique({ where: { userId: other.id } })).toBeNull();
});
