// DB integration: members can report a comment, staff see what it says, and "remove content" deletes it.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { User } from "@prisma/client";
import { db } from "@/lib/db";
import { reportsHandler, removeTarget, targetOwner } from "@/lib/discovery/handlers/admin";
import { reportTargets } from "@/lib/admin/report-targets";

const TAG = "rpc" + Math.random().toString(36).slice(2, 8);
let author: User, reporter: User, commentId: string;

const post = (user: User, data: unknown) => {
  const url = new URL("http://localhost/api/reports-v2");
  return reportsHandler({ req: new Request(url, { method: "POST", body: JSON.stringify(data) }), method: "POST", path: ["reports-v2"], route: "reports-v2", url, user });
};

beforeAll(async () => {
  const mk = (n: string) => db.user.create({ data: { email: `${TAG}_${n}@example.test`, username: `${TAG}_${n}`, name: n, ageConfirmedAt: new Date() } });
  author = await mk("a");
  reporter = await mk("r");
  const p = await db.post.create({ data: { authorId: reporter.id, body: "hello", preview: "hello", consentConfirmed: true } });
  commentId = (await db.comment.create({ data: { postId: p.id, authorId: author.id, body: "nasty comment" } })).id;
});
afterAll(async () => {
  const ids = [author.id, reporter.id];
  await db.report.deleteMany({ where: { reporterId: { in: ids } } });
  await db.auditLog.deleteMany({ where: { actorId: { in: ids } } });
  await db.rateLimit.deleteMany({ where: { key: { contains: reporter.id } } });
  await db.user.deleteMany({ where: { id: { in: ids } } });
  await db.$disconnect();
});

describe("comment reports", () => {
  it("a member can report a comment", async () => {
    const res = await post(reporter, { targetType: "COMMENT", targetId: commentId, reason: "harassing me in comments" });
    expect(res?.status).toBe(201);
    expect(await targetOwner("COMMENT", commentId)).toBe(author.id);
  });
  it("staff see the comment text and its author", async () => {
    const t = (await reportTargets([{ type: "COMMENT", id: commentId }])).get(`COMMENT:${commentId}`);
    expect(t).toMatchObject({ label: "nasty comment", ownerId: author.id });
  });
  it("removing the content deletes the comment", async () => {
    await removeTarget("COMMENT", commentId);
    expect(await db.comment.findUnique({ where: { id: commentId } })).toBeNull();
  });
});
