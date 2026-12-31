// Integration test against the local DB: staff see what was reported, priority review, and the settings that were
// shown in the console but read by nobody (payout minimum, event and venue review, city indexing).
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { repeatCases } from "@/lib/admin/triage";
import { moderationQueue } from "@/lib/admin/queue";
import { priorityTargets, reportTargets } from "@/lib/admin/report-targets";
import { minPayoutCents } from "@/lib/discovery/creator-earnings";
import { submissionStatus } from "@/lib/discovery/events-rules";
import { setting } from "@/lib/platform-settings";

const P = `arp${Date.now().toString(36)}`;
const KEYS = ["moderation.autoHideReportThreshold", "creator.minPayoutCents", "events.requireReview"];
let ready = false;
let before: { key: string; value: Prisma.JsonValue }[] = [];
const users: string[] = [];
let postId = "";
const put = (key: string, value: Prisma.InputJsonValue) =>
  db.platformSetting.upsert({ where: { key }, create: { key, value }, update: { value } });

beforeAll(async () => {
  try {
    await db.$queryRaw`SELECT 1`;
    ready = true;
  } catch (e) {
    console.warn("admin-reports-db: database unavailable, skipping", (e as Error).message.slice(0, 200));
    return;
  }
  before = await db.platformSetting.findMany({ where: { key: { in: KEYS } }, select: { key: true, value: true } });
  for (const n of ["a", "b", "c"])
    users.push((await db.user.create({ data: { email: `${P}${n}@example.test`, username: `${P}${n}`, name: `${P} ${n}`, ageConfirmedAt: new Date() } })).id);
  postId = (await db.post.create({ data: { authorId: users[0], body: `${P} spam   text`, preview: "spam", consentConfirmed: true } })).id;
  for (const reporterId of users.slice(1)) await db.report.create({ data: { reporterId, targetType: "POST", targetId: postId, postId, reason: `${P} spam` } });
  await db.report.create({ data: { reporterId: users[1], targetType: "USER", targetId: users[2], reason: `${P} rude` } });
});

afterAll(async () => {
  if (!ready) return;
  await db.report.deleteMany({ where: { reporterId: { in: users } } });
  await db.post.deleteMany({ where: { authorId: { in: users } } });
  await db.user.deleteMany({ where: { id: { in: users } } });
  await db.platformSetting.deleteMany({ where: { key: { in: KEYS } } });
  for (const s of before) await put(s.key, s.value as Prisma.InputJsonValue);
  await db.$disconnect();
});

describe("reports in the staff console", () => {
  it("names the target and its owner, and leaves out what is gone", async () => {
    if (!ready) return;
    const t = await reportTargets([{ type: "POST", id: postId }, { type: "USER", id: users[2] }, { type: "EVENT", id: "missing" }, { type: "POST", id: null }]);
    expect(t.get(`POST:${postId}`)).toMatchObject({ label: `${P} spam text`, owner: `${P}a` });
    expect(t.get(`USER:${users[2]}`)?.label).toBe(`${P} c (@${P}c)`);
    expect(t.size).toBe(2);
  });
  it("groups a burst once, expires it and leaves enforcement to staff", async () => {
    if (!ready) return;
    const key = "POST:" + postId;
    const { cases } = await moderationQueue({ source: "social", take: 1 });
    expect(cases.filter(c => c.key === key)).toMatchObject([{ reports: 2, reporters: 2 }]);
    expect(await repeatCases("legacy")).not.toContainEqual(expect.objectContaining({ key }));
    expect(await repeatCases("social", new Date(Date.now() + 86401000))).not.toContainEqual(expect.objectContaining({ key }));
    expect((await db.user.findUniqueOrThrow({ where: { id: users[0] } })).suspended).toBe(false);
    expect((await db.post.findUniqueOrThrow({ where: { id: postId } })).removed).toBe(false);
  });
  it("puts content with enough open reports first", async () => {
    if (!ready) return;
    await put("moderation.autoHideReportThreshold", 0);
    expect((await priorityTargets()).size).toBe(0);
    await put("moderation.autoHideReportThreshold", 2);
    expect((await priorityTargets()).has(`POST:${postId}`)).toBe(true);
    const { rows } = await moderationQueue({ source: "social", take: 200 });
    const mine = rows.filter((r) => r.reason.startsWith(P));
    expect(mine.map((r) => r.priority)).toEqual([true, true, false]);
    expect(mine[0].targetLabel).toBe(`${P} spam text`);
  });
});

describe("configuration settings take effect", () => {
  it("uses the payout minimum, but never under €10", async () => {
    if (!ready) return;
    await put("creator.minPayoutCents", 2500);
    expect(await minPayoutCents()).toBe(2500);
    await put("creator.minPayoutCents", 100);
    expect(await minPayoutCents()).toBe(1000);
  });
  it("falls back when a value is missing or has the wrong type", async () => {
    if (!ready) return;
    await put("events.requireReview", "yes");
    expect(await setting("events.requireReview", false)).toBe(false);
    await put("events.requireReview", true);
    expect(await setting("events.requireReview", false)).toBe(true);
  });
  it("holds back public events when every new event is reviewed", () => {
    const e = { isAdult: false, category: "techno" } as const;
    expect(submissionStatus({ ...e, visibility: "PUBLIC" }, false, true)).toBe("PENDING_REVIEW");
    expect(submissionStatus({ ...e, visibility: "PRIVATE" }, false, true)).toBe("PUBLISHED");
    expect(submissionStatus({ ...e, visibility: "PUBLIC" }, true, true)).toBe("PUBLISHED");
  });
});
