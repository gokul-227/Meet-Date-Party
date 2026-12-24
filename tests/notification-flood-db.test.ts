// DB integration: toggling a like, reaction or follow repeatedly notifies the other person once per day, not each time.
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { User } from "@prisma/client";

const TOKEN = "nfl-" + Math.random().toString(36).slice(2);
vi.mock("next/headers", () => ({ cookies: async () => ({ get: (n: string) => (n === "fo_session" ? { value: TOKEN } : undefined), set: () => {}, delete: () => {} }), headers: async () => new Headers() }));
vi.mock("@/lib/security", async (orig) => ({ ...(await orig<typeof import("@/lib/security")>()), checkOrigin: () => {} }));
import { db } from "@/lib/db";
import { hash } from "@/lib/security";
import { POST } from "@/app/api/[...path]/route";

const TAG = "nfl" + Math.random().toString(36).slice(2, 8);
let fan: User, creator: User;
let postId = "";
const post = (path: string, body: unknown) =>
  POST(new Request("http://localhost/api/" + path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }), {
    params: Promise.resolve({ path: path.split("/") }),
  });

beforeAll(async () => {
  fan = await db.user.create({ data: { email: `${TAG}_f@example.test`, username: `${TAG}_f`, name: "Fan Example", ageConfirmedAt: new Date(), emailVerifiedAt: new Date() } });
  creator = await db.user.create({
    data: {
      email: `${TAG}_c@example.test`, username: `${TAG}_c`, name: "Creator Example", role: "CREATOR", ageConfirmedAt: new Date(), emailVerifiedAt: new Date(),
      creator: { create: { bio: "", category: "Music", monthlyPriceCents: 0, verification: "APPROVED", consentAcceptedAt: new Date() } },
    },
  });
  postId = (await db.post.create({ data: { authorId: creator.id, body: "hello", preview: "hello", visibility: "PUBLIC", published: true, consentConfirmed: true } })).id;
  await db.session.create({ data: { tokenHash: hash(TOKEN), userId: fan.id, expiresAt: new Date(Date.now() + 3600_000) } });
});
afterAll(async () => {
  const ids = [fan.id, creator.id];
  await db.auditLog.deleteMany({ where: { actorId: { in: ids } } });
  await db.user.deleteMany({ where: { id: { in: ids } } });
  for (const id of ids) await db.rateLimit.deleteMany({ where: { key: { contains: id } } });
  await db.$disconnect();
});

const count = (type: string) => db.notification.count({ where: { userId: creator.id, type } });

describe("notification flooding", () => {
  it("like toggled on and off notifies once", async () => {
    for (let i = 0; i < 6; i++) expect((await post(`posts/${postId}/like`, {})).status).toBe(200);
    expect(await count("like")).toBe(1);
  });
  it("reaction removed and re-added notifies once", async () => {
    await db.notification.deleteMany({ where: { userId: creator.id } });
    for (const kind of ["LOVE", null, "HAHA", null, "LIKE"]) expect((await post("social/react", { postId, kind })).status).toBe(200);
    expect(await count("like")).toBe(1);
  });
  it("follow toggled on and off notifies once", async () => {
    for (let i = 0; i < 6; i++) expect((await post("follow", { creatorId: creator.id })).status).toBe(200);
    expect(await count("follow")).toBe(1);
  });
});
