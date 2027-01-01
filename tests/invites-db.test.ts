// DB integration: invite links, who may see what, recording a referral at the end of sign-up, purge and export, and
// what a signed-out visitor sees of a shared outing.
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { User } from "@prisma/client";

let pending: User | null = null;
vi.mock("@/lib/security", async (orig) => {
  const real = await orig<typeof import("@/lib/security")>();
  return { ...real, checkOrigin: () => {}, viewer: async () => (pending?.ageConfirmedAt ? pending : null), pendingViewer: async () => pending };
});
import { db } from "@/lib/db";
import { HttpError } from "@/lib/security";
import { POST } from "@/app/api/[...path]/route";
import { invitesHandler } from "@/lib/discovery/handlers/invites";
import { inviteCodeFor, inviterByCode, recordReferral } from "@/lib/invites-server";
import { exportUser, purgeUser } from "@/lib/account/deletion";
import { loadOutingPreview, openPublicOutings } from "@/lib/outing-preview";

const TAG = "invtest" + Math.random().toString(36).slice(2, 8);
const ids: string[] = [];
const mk = async (n: string, extra = {}) => {
  const u = await db.user.create({ data: { email: `${TAG}_${n}@example.test`, username: `${TAG}_${n}`, name: `Anna${n} Secretname`, ageConfirmedAt: new Date(), emailVerifiedAt: new Date(), ...extra } });
  ids.push(u.id);
  return u;
};
async function call(user: User | null, method: "GET" | "POST", route: string) {
  const url = new URL("http://localhost/api/" + route);
  try {
    const r = await invitesHandler({ req: new Request(url, { method }), method, path: route.split("/"), route, url, user });
    return r ? { status: r.status, body: await r.json() } : { status: 0, body: null };
  } catch (e) {
    if (e instanceof HttpError) return { status: e.status, body: { error: e.message } };
    throw e;
  }
}
async function finishSignUp(u: User, extra: Record<string, unknown>) {
  pending = u;
  const res = await POST(
    new Request("http://localhost/api/auth/oauth/complete", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: u.name, ageConfirmed: true, termsAccepted: true, ...extra }) }),
    { params: Promise.resolve({ path: ["auth", "oauth", "complete"] }) },
  );
  pending = null;
  return res;
}
let A: User, B: User;
beforeAll(async () => {
  [A, B] = [await mk("a"), await mk("b")];
});
afterAll(async () => {
  await db.outing.deleteMany({ where: { hostId: { in: ids } } });
  await db.event.deleteMany({ where: { slug: { startsWith: TAG } } });
  await db.city.deleteMany({ where: { slug: `${TAG}-city` } });
  await db.country.deleteMany({ where: { code: "XV" } });
  await db.auditLog.deleteMany({ where: { OR: [{ actorId: { in: ids } }, { targetId: { in: ids } }] } });
  for (const id of ids) await db.rateLimit.deleteMany({ where: { key: { contains: id } } });
  await db.user.deleteMany({ where: { id: { in: ids } } });
});

describe("invite link API", () => {
  it("needs sign-in for everything except the first-name lookup", async () => {
    for (const [m, r] of [["GET", "invites"], ["POST", "invites/link"], ["POST", "invites/reset"]] as const) expect((await call(null, m, r)).status, r).toBe(401);
  });
  it("creates one stable code per member and shows only a first name for it", async () => {
    const one = (await call(A, "POST", "invites/link")).body.code;
    expect((await call(A, "POST", "invites/link")).body.code).toBe(one);
    expect((await call(B, "POST", "invites/link")).body.code).not.toBe(one);
    expect(await call(null, "GET", `invites/by/${one}`)).toEqual({ status: 200, body: { name: "Annaa" } });
    expect((await call(null, "GET", "invites/by/zzzzzzzzzz")).status).toBe(404);
    expect((await call(null, "GET", "invites/by/not-a-code")).status).toBe(404);
  });
  it("switches the old code off on reset", async () => {
    const old = await inviteCodeFor(A.id);
    const fresh = (await call(A, "POST", "invites/reset")).body.code;
    expect(fresh).not.toBe(old);
    expect(await inviterByCode(old)).toBeNull();
    expect((await inviterByCode(fresh))?.id).toBe(A.id);
  });
});

describe("recording a referral", () => {
  it("is stored when a new member finishes signing up, and the inviter sees and hears about it", async () => {
    const n = await mk("new1", { ageConfirmedAt: null });
    expect((await finishSignUp(n, { ref: await inviteCodeFor(A.id) })).status).toBe(200);
    expect(await db.referral.findUnique({ where: { referredId: n.id } })).toMatchObject({ referrerId: A.id });
    expect((await call(A, "GET", "invites")).body.joined.map((j: { user: { id: string } }) => j.user.id)).toEqual([n.id]);
    expect((await call(B, "GET", "invites")).body.joined).toEqual([]); // only the inviter's own list
    expect(await db.notification.count({ where: { userId: A.id, type: "invite" } })).toBe(1);
    // A second link later changes nothing, also not through a repeated request.
    const now = await db.user.findUniqueOrThrow({ where: { id: n.id } });
    expect((await finishSignUp(now, { ref: await inviteCodeFor(B.id) })).status).toBe(200);
    expect(await recordReferral(now, await inviteCodeFor(B.id))).toBe(false);
    expect(await db.referral.count({ where: { referredId: n.id } })).toBe(1);
  });
  it("never credits an existing member", async () => {
    expect((await finishSignUp(B, { ref: await inviteCodeFor(A.id) })).status).toBe(200);
    expect(await db.referral.count({ where: { referredId: B.id } })).toBe(0);
  });
  it("signs up normally with a missing, malformed, unknown or own code", async () => {
    for (const [i, ref] of [undefined, "<script>", "zzzzzzzzzz", 42].entries()) {
      const n = await mk(`bad${i}`, { ageConfirmedAt: null });
      expect((await finishSignUp(n, { ref })).status).toBe(200);
      expect(await db.referral.count({ where: { referredId: n.id } })).toBe(0);
    }
    expect(await recordReferral(A, await inviteCodeFor(A.id))).toBe(false);
  });
  it("ignores codes of suspended members, and hides blocked or suspended people from the list", async () => {
    const S = await mk("susp");
    const code = await inviteCodeFor(S.id);
    const x = await mk("x");
    await recordReferral(x, code);
    expect((await call(S, "GET", "invites")).body.joined).toHaveLength(1);
    await db.userBlock.create({ data: { blockerId: x.id, blockedId: S.id } });
    expect((await call(S, "GET", "invites")).body.joined).toHaveLength(0);
    await db.user.update({ where: { id: S.id }, data: { suspended: true } });
    expect(await inviterByCode(code)).toBeNull();
  });
  it("is part of the data export and removed with the account", async () => {
    const [p, r] = [await mk("p"), await mk("r")];
    await recordReferral(r, await inviteCodeFor(p.id));
    expect((await exportUser(p.id)).inviteLink).toMatchObject({ joined: [{ referredId: r.id }], invitedBy: null });
    expect((await exportUser(r.id)).inviteLink.invitedBy).toMatchObject({ referrerId: p.id });
    await purgeUser(p.id);
    expect(await db.inviteCode.count({ where: { userId: p.id } })).toBe(0);
    expect(await db.referral.count({ where: { referredId: r.id } })).toBe(0);
  });
});

describe("shared outing, signed out", () => {
  it("shows open public outings with only the host's first name, and nothing else", async () => {
    await db.country.upsert({ where: { code: "XV" }, create: { code: "XV", name: TAG }, update: {} });
    const city = await db.city.create({ data: { slug: `${TAG}-city`, name: "Test", asciiName: "Test", countryCode: "XV", lat: 0, lng: 0, timezone: "UTC" } });
    const soon = new Date(Date.now() + 86_400_000);
    const ev = (o = {}) => db.event.create({ data: { slug: `${TAG}-${Math.random().toString(36).slice(2)}`, title: "Gig", category: "concert", startsAt: soon, timezone: "UTC", cityId: city.id, ...o } });
    const outing = (o = {}) => db.outing.create({ data: { hostId: A.id, kind: "GROUP_OUTING" as const, title: "Drinks", cityId: city.id, startsAt: soon, maxSize: 4, ...o } });
    const open = await outing({ eventId: (await ev()).id });
    await db.outingMember.create({ data: { outingId: open.id, userId: B.id, status: "ACCEPTED" } });
    const seen = await loadOutingPreview(open.id);
    expect(seen).toMatchObject({ title: "Drinks", places: 2 });
    expect(seen?.hostFirstName).toMatch(/^Anna/);
    const text = JSON.stringify(seen);
    for (const secret of ["Secretname", A.id, B.id, A.username]) expect(text).not.toContain(secret);
    for (const hidden of [
      await outing({ visibility: "INVITE_ONLY" }),
      await outing({ status: "CANCELED" }),
      await outing({ startsAt: new Date(Date.now() - 86_400_000) }),
      await outing({ eventId: (await ev({ visibility: "PRIVATE" })).id }),
      await outing({ eventId: (await ev({ isAdult: true })).id }),
    ])
      expect(await loadOutingPreview(hidden.id)).toBeNull();
    expect(await loadOutingPreview("../x")).toBeNull();
    // The /go-together list: the same rule, facts only (not even the first name).
    const listed = (await openPublicOutings()).filter((o) => o.city.slug === city.slug);
    expect(listed.map((o) => o.id)).toEqual([open.id]);
    expect(JSON.stringify(listed)).not.toContain("Anna");
  });
});
