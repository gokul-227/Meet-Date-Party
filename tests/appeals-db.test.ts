import { expect, it } from "vitest";
import type { User } from "@prisma/client";
import { db } from "@/lib/db";
import { appealsHandler } from "@/lib/discovery/handlers/appeals";

async function call(user: User, route: string, data?: object) {
  const url = new URL("http://localhost/api/" + route);
  const method = data ? "POST" : "GET";
  const req = new Request(url, { method, body: JSON.stringify(data) });
  const result = await appealsHandler({ user, route, method, url, req, path: route.split("/") });
  return result?.json();
}

it("tells a reporter the outcome in plain terms", async () => {
  const { reportOutcome } = await import("@/lib/discovery/handlers/appeals");
  expect(reportOutcome("OPEN", null)).toBe("WAITING");
  expect(reportOutcome("DISMISSED", "DISMISSED: spam")).toBe("NONE");
  expect(reportOutcome("RESOLVED", "NONE: nothing found")).toBe("NONE");
  expect(reportOutcome("RESOLVED", "REMOVE_CONTENT: removed")).toBe("ACTION");
  expect(reportOutcome("RESOLVED", "SUSPEND_USER")).toBe("ACTION");
});

it.runIf(process.env.DATABASE_URL)("deduplicates appeals, separates reviewers and logs one redacted decision", async () => {
  const prefix = "ap" + Date.now();
  const create = (suffix: string) => {
    const username = prefix + suffix;
    return db.user.create({ data: {
      username, name: username, email: username + "@example.invalid",
      emailVerifiedAt: new Date(), role: suffix === "member" ? "SUBSCRIBER" : "ADMIN",
    } });
  };
  const [member, first, second] = await Promise.all(["member", "first", "second"].map(create));
  const { id: reportId } = await db.report.create({ data: {
    reporterId: member.id, reviewerId: first.id, reason: "fixture", status: "DISMISSED",
  } });
  try {
    const body = { reportId, reason: "Missed context" };
    await expect(call(second, "appeals", body)).rejects.toMatchObject({ status: 404 });
    await Promise.all([call(member, "appeals", body), call(member, "appeals", body)]);
    expect(await db.reportAppeal.count({ where: { reportId } })).toBe(1);
    expect(JSON.stringify(await call(member, "appeals"))).not.toContain(first.id);
    // The reporter sees their report, the outcome in plain terms and their appeal; never the moderator's note.
    expect(await call(member, "appeals")).toContainEqual(
      expect.objectContaining({ id: reportId, reason: "fixture", outcome: "NONE", eligible: true, appeal: { decision: null } }),
    );
    expect(JSON.stringify(await call(member, "appeals"))).not.toContain("resolution");
    const route = "appeals/review";
    const decision = { reportId, decision: "REOPENED" };
    await expect(call(member, route)).rejects.toMatchObject({ status: 403 });
    await expect(call({ ...second, staffRole: "SUPPORT" }, route)).rejects.toMatchObject({ status: 403 });
    expect((await call(first, route)).reports).not.toContainEqual(expect.objectContaining({ reportId }));
    await expect(call(first, route, decision)).rejects.toMatchObject({ status: 403 });
    expect((await call(second, route)).reports).toContainEqual(expect.objectContaining({ reportId }));
    await call(second, route, decision);
    await expect(call(second, route, decision)).rejects.toMatchObject({ status: 403 });
    expect(await db.report.findUnique({ where: { id: reportId }, include: { appeal: true } })).toMatchObject({
      status: "OPEN", appeal: { reviewerId: second.id, decision: "REOPENED" },
    });
    // The reporter is told, and the list says it is being looked at again.
    expect(await db.notification.findFirst({ where: { userId: member.id, type: "report" } })).toMatchObject({
      text: expect.stringContaining("appeal was accepted"), href: "/settings#appeals",
    });
    expect(await call(member, "appeals")).toContainEqual(expect.objectContaining({ id: reportId, outcome: "WAITING", eligible: false }));
    // Nobody else picked it up in time: the person who decided may review it.
    await db.reportAppeal.update({ where: { reportId }, data: { decision: null, reviewerId: null, decidedAt: null, createdAt: new Date(Date.now() - 8 * 86_400_000) } });
    await call(first, route, { reportId, decision: "UPHELD" });
    const logs = await db.auditLog.findMany({ where: { targetId: reportId } });
    expect(logs).toHaveLength(3);
    expect(logs.every(log => !log.detail)).toBe(true);
  } finally {
    await db.auditLog.deleteMany({ where: { targetId: reportId } });
    await db.notification.deleteMany({ where: { userId: member.id } });
    await db.report.delete({ where: { id: reportId } });
    await db.user.deleteMany({ where: { id: { in: [member.id, first.id, second.id] } } });
  }
});
