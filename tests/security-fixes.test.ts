// Security fixes 2026-12-06: SEC-001/006/011 (rate-limit buckets + client IP), SEC-002 (EXIF stripping),
// SEC-004 (18+ column + tip block), CODE-001/SEC-005 (no self-confirm outside dev sandbox), SEC-014 (login limits).
import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest";
import sharp from "sharp";
import { db } from "@/lib/db";
import { HttpError } from "@/lib/security";
import { clientIp, loginRateLimits, mutationBuckets } from "@/lib/login-code";
import { sanitizeImage } from "@/lib/storage";
import { sandboxEvent, selfConfirmAllowed } from "@/lib/payments";
import { isExplicit, markPreview } from "@/lib/discovery/adult-content";
import { creatorHandler } from "@/lib/discovery/handlers/creator";

const env = { ...process.env };
afterEach(() => {
  process.env = { ...env };
});
const setEnv = (k: string, v: string | undefined) => {
  if (v === undefined) delete (process.env as Record<string, string | undefined>)[k];
  else (process.env as Record<string, string | undefined>)[k] = v;
};
const req = (h: Record<string, string>) => new Request("http://x/api/test", { headers: h });

describe("SEC-006 client IP", () => {
  it("trusts cf-connecting-ip only", () => {
    expect(clientIp(req({ "cf-connecting-ip": "1.2.3.4", "x-forwarded-for": "9.9.9.9" }))).toBe("1.2.3.4");
  });
  it("ignores spoofable forwarding headers unless TRUST_PROXY is set", () => {
    setEnv("TRUST_PROXY", undefined);
    expect(clientIp(req({ "x-forwarded-for": "9.9.9.9", "x-real-ip": "8.8.8.8" }))).toBe("unknown");
    setEnv("TRUST_PROXY", "1");
    expect(clientIp(req({ "x-forwarded-for": "9.9.9.9, 10.0.0.1" }))).toBe("9.9.9.9");
  });
});

describe("SEC-001/SEC-011 mutation buckets", () => {
  it("keys by user when signed in, by IP otherwise, with a shared generous ceiling", () => {
    const [userBucket, ceiling] = mutationBuckets("u1", "1.2.3.4");
    expect(userBucket[0]).toBe("mutation-user:u1");
    const [ipBucket] = mutationBuckets(null, "1.2.3.4");
    expect(ipBucket[0]).toMatch(/^mutation-ip:/);
    expect(ipBucket[0]).not.toContain("1.2.3.4");
    expect(mutationBuckets(null, "5.6.7.8")[0][0]).not.toBe(ipBucket[0]);
    expect(ceiling[0]).toBe("mutation-global");
    expect(ceiling[1]).toBeGreaterThan(userBucket[1] * 10);
  });
});

describe("SEC-014 login limits", () => {
  it("tight limit is per email+IP, per-email ceiling is higher", () => {
    for (const kind of ["code", "verify"] as const) {
      const a = loginRateLimits(kind, "Victim@Example.test", "1.1.1.1");
      const b = loginRateLimits(kind, "victim@example.test", "2.2.2.2");
      const pair = (l: typeof a) => l.find(([k]) => k.includes("email-ip"))!;
      const email = (l: typeof a) => l.find(([k]) => /-email:/.test(k))!;
      expect(pair(a)[0]).not.toBe(pair(b)[0]); // attacker IP has its own bucket
      expect(email(a)[0]).toBe(email(b)[0]); // same normalized inbox
      expect(email(a)[1]).toBeGreaterThan(pair(a)[1]);
    }
  });
});

describe("SEC-002 image metadata stripping", () => {
  it("drops EXIF from JPEG and keeps it a JPEG", async () => {
    const withExif = await sharp({ create: { width: 8, height: 8, channels: 3, background: "#f00" } })
      .jpeg()
      .withExif({ IFD0: { Make: "SpyCam", Copyright: "GPS 52.37N 4.89E" } })
      .toBuffer();
    expect((await sharp(withExif).metadata()).exif).toBeDefined();
    const clean = await sanitizeImage(withExif, "image/jpeg");
    const meta = await sharp(clean).metadata();
    expect(meta.format).toBe("jpeg");
    expect(meta.exif).toBeUndefined();
    expect(clean.includes(Buffer.from("SpyCam"))).toBe(false);
  });
  it("rejects undecodable images with 400", async () => {
    await expect(sanitizeImage(Buffer.from("not an image"), "image/png")).rejects.toMatchObject({ status: 400 });
  });
});

describe("CODE-001/SEC-005 self-confirm guard", () => {
  it("is allowed only in sandbox outside production", async () => {
    setEnv("PAYMENT_MODE", "sandbox");
    setEnv("NODE_ENV", "test");
    expect(selfConfirmAllowed()).toBe(true);
    setEnv("NODE_ENV", "production");
    expect(selfConfirmAllowed()).toBe(false);
    await expect(sandboxEvent("x", "payment.succeeded")).rejects.toMatchObject({ status: 403 });
    setEnv("NODE_ENV", "test");
    setEnv("PAYMENT_MODE", "live");
    expect(selfConfirmAllowed()).toBe(false);
    await expect(sandboxEvent("x", "payment.refunded")).rejects.toBeInstanceOf(HttpError);
  });
});

describe("SEC-004 explicit flag", () => {
  it("column or legacy prefix both count", () => {
    expect(isExplicit({ preview: "hi", explicit: true })).toBe(true);
    expect(isExplicit({ preview: markPreview("hi", true), explicit: false })).toBe(true);
    expect(isExplicit({ preview: "hi", explicit: false })).toBe(false);
  });
});

describe("SEC-004 tips blocked for 18+ creators (database)", () => {
  const P = `sfx${Date.now().toString(36)}`;
  const users: string[] = [];
  let ready = false;
  beforeAll(async () => {
    try {
      await db.$queryRaw`SELECT 1`;
      ready = true;
    } catch {
      return;
    }
    for (const n of ["a", "b", "f"]) {
      const u = await db.user.create({
        data: {
          email: `${P}${n}@example.test`,
          username: `${P}${n}`,
          name: n,
          ageConfirmedAt: new Date(),
          emailVerifiedAt: new Date(),
          role: n === "f" ? "SUBSCRIBER" : "CREATOR",
        },
      });
      users.push(u.id);
    }
    // a: explicit via column; b: explicit only via legacy prefix (pre-migration row).
    await db.post.create({ data: { authorId: users[0], body: "x", preview: "[18+] x", explicit: true, consentConfirmed: true } });
    await db.post.create({ data: { authorId: users[1], body: "x", preview: "[18+] old", consentConfirmed: true } });
  });
  afterAll(async () => {
    if (ready) await db.user.deleteMany({ where: { id: { in: users } } });
  });
  const tip = async (username: string) => {
    const fan = await db.user.findUniqueOrThrow({ where: { id: users[2] } });
    const r = new Request("http://x/api/tips", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ username, amountCents: 500 }),
    });
    try {
      const res = await creatorHandler({ req: r, method: "POST", path: ["tips"], route: "tips", url: new URL(r.url), user: fan });
      return { status: res!.status, error: "" };
    } catch (e) {
      return { status: (e as HttpError).status, error: (e as Error).message };
    }
  };
  it("refuses tips to a creator with any 18+ post (column or prefix)", async () => {
    if (!ready) return;
    for (const n of ["a", "b"]) {
      const r = await tip(`${P}${n}`);
      expect(r.status).toBe(400);
      expect(r.error).toMatch(/18\+/);
    }
    expect(await db.tip.count({ where: { senderId: users[2] } })).toBe(0);
  });
  it("GET /tiers reports tipsAllowed=false for 18+ creators (hides the tip form)", async () => {
    if (!ready) return;
    const fan = await db.user.findUniqueOrThrow({ where: { id: users[2] } });
    for (const n of ["a", "b"]) {
      const u = new URL(`http://x/api/tiers?creator=${P}${n}`);
      const res = await creatorHandler({ req: new Request(u), method: "GET", path: ["tiers"], route: "tiers", url: u, user: fan });
      expect((await res!.json()).tipsAllowed).toBe(false);
    }
  });
});
