// DB integration: subscribing to a creator in production, where no client may confirm a payment. A paid checkout is
// refused before anything is written; a free subscription works. Also: a taken username gets a clear answer, and the
// browser may use the camera for door check-in.
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { User } from "@prisma/client";

const TOKEN = "cko-" + Math.random().toString(36).slice(2);
vi.mock("next/headers", () => ({ cookies: async () => ({ get: (n: string) => (n === "fo_session" ? { value: TOKEN } : undefined), set: () => {}, delete: () => {} }), headers: async () => new Headers() }));
vi.mock("@/lib/security", async (orig) => ({ ...(await orig<typeof import("@/lib/security")>()), checkOrigin: () => {} }));
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SubscriptionsPage } from "@/components/account/pages";
import { db } from "@/lib/db";
import { hash } from "@/lib/security";
import { GET, POST } from "@/app/api/[...path]/route";
import nextConfig from "../next.config";
import { filterSummary } from "@/components/dating/options";

const TAG = "cko" + Math.random().toString(36).slice(2, 8);
const env = { ...process.env };
let fan: User, free: User, paid: User;
const mk = (n: string, priceCents?: number) =>
  db.user.create({
    data: {
      email: `${TAG}_${n}@example.test`,
      username: `${TAG}_${n}`,
      name: `${n} Example`,
      ageConfirmedAt: new Date(),
      emailVerifiedAt: new Date(),
      ...(priceCents === undefined
        ? {}
        : { role: "CREATOR" as const, creator: { create: { bio: "", category: "Music", monthlyPriceCents: priceCents, verification: "APPROVED" as const, consentAcceptedAt: new Date() } } }),
    },
  });
const post = (path: string, body: unknown) =>
  POST(new Request("http://localhost/api/" + path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }), {
    params: Promise.resolve({ path: path.split("/") }),
  });
const checkout = (u: User) => post("subscriptions/checkout", { creatorId: u.id, idempotencyKey: crypto.randomUUID() });

beforeAll(async () => {
  fan = await mk("fan");
  free = await mk("free", 0);
  paid = await mk("paid", 500);
  await db.session.create({ data: { tokenHash: hash(TOKEN), userId: fan.id, expiresAt: new Date(Date.now() + 3600_000) } });
  Object.assign(process.env, { NODE_ENV: "production", PAYMENT_MODE: "sandbox", PAYMENT_WEBHOOK_SECRET: "x".repeat(40) });
});
afterAll(async () => {
  process.env = env;
  const ids = [fan.id, free.id, paid.id];
  const payments = await db.paymentTransaction.findMany({ where: { userId: fan.id } });
  await db.auditLog.deleteMany({ where: { OR: [{ actorId: { in: ids } }, { targetId: { in: payments.map((p) => p.id) } }] } });
  await db.paymentTransaction.deleteMany({ where: { userId: fan.id } });
  await db.subscription.deleteMany({ where: { subscriberId: fan.id } });
  await db.user.deleteMany({ where: { id: { in: ids } } });
  await db.$disconnect();
});

describe("creator subscriptions in production", () => {
  it("refuses a paid checkout up front and leaves no pending payment behind", async () => {
    const r = await checkout(paid);
    expect(r.status).toBe(503);
    expect((await r.json()).error).toMatch(/not open yet.*not been charged/i);
    expect(await db.subscription.count({ where: { subscriberId: fan.id, creatorId: paid.id } })).toBe(0);
  });
  it("lets a member join a free subscription", async () => {
    const r = await checkout(free);
    expect(r.status).toBe(200);
    const done = await post("subscriptions/confirm", { transactionId: (await r.json()).transactionId });
    expect(done.status).toBe(200);
    expect((await db.subscription.findFirstOrThrow({ where: { subscriberId: fan.id, creatorId: free.id } })).status).toBe("ACTIVE");
    const list = await GET(new Request("http://localhost/api/subscriptions"), { params: Promise.resolve({ path: ["subscriptions"] }) });
    const [sub] = await list.json();
    expect(sub).toMatchObject({ priceCents: 0, status: "ACTIVE", entitled: true });
    expect(sub.creator).toEqual({ id: free.id, name: free.name, username: free.username, avatarId: null, category: "Music", coverId: null });
    const html = renderToStaticMarkup(createElement(SubscriptionsPage, { rows: [sub], act: async () => undefined }));
    expect(html).toContain("<dd>Free</dd>");
    expect(html).not.toContain("Refund");
  });
  it("does not confirm a free checkout once the creator asks for money", async () => {
    await db.paymentTransaction.deleteMany({ where: { userId: fan.id } });
    await db.subscription.deleteMany({ where: { subscriberId: fan.id } });
    const { transactionId } = await (await checkout(free)).json();
    await db.creatorProfile.update({ where: { userId: free.id }, data: { monthlyPriceCents: 900 } });
    expect((await post("subscriptions/confirm", { transactionId })).status).toBe(403);
  });
});

describe("clear answers", () => {
  it("says a username is taken", async () => {
    const r = await post("settings", { name: "Fan Example", username: paid.username, emailNotifications: true, allowMessages: true, privateProfile: false });
    expect(r.status).toBe(409);
    expect((await r.json()).error).toBe("That username is taken. Choose another one.");
  });
  it("names the goals that narrow dating discovery", () => {
    const p = { genders: ["woman"], min_age: 20, max_age: 30, distance_km: 10 };
    expect(filterSummary(p).goals).toBe("");
    expect(filterSummary({ ...p, intentions: ["new_friends"] }).goals).toBe("New friends");
    expect(filterSummary({ ...p, only_matching_intentions: true }).goals).toBe("Same as mine");
  });
  it("allows the camera on our own pages, for ticket scanning", async () => {
    const headers = (await nextConfig.headers!())[0].headers;
    expect(headers.find((h) => h.key === "Permissions-Policy")!.value).toContain("camera=(self)");
  });
});

describe("profile and creator GET dispatch", () => {
  const get = (path: string) => GET(new Request("http://localhost/api/" + path), {
    params: Promise.resolve({ path: path.split("/") }),
  });

  it("reserves me for discovery and keeps legacy usernames readable", async () => {
    expect((await get("profile/me")).status).toBe(200);
    const profile = await get("profile/" + free.username);
    expect(profile.status).toBe(200);
    expect((await profile.json()).creator.username).toBe(free.username);
    expect((await get("creator/tiers")).status).toBe(403);
  });

  it("returns 404 for unknown paths including trailing segments", async () => {
    for (const path of ["profile/me/extra", "profile/" + free.username + "/extra",
      "creator/unknown", "creator/earnings-v2/extra", "unknown", "constructor"]) {
      expect((await get(path)).status, path).toBe(404);
    }
  });
});
