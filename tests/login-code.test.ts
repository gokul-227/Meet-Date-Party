// Passwordless sign-in codes: generation, hashing, attempts, expiry, cooldown and the email template.
import { describe, it, expect, afterAll } from "vitest";
import { db } from "@/lib/db";
import { HttpError } from "@/lib/security";
import {
  codeHash,
  consumeCode,
  emailKey,
  issueCode,
  newCode,
  sameHash,
  userForVerifiedEmail,
  CODE_MAX_ATTEMPTS,
} from "@/lib/login-code";
import { loginCodeMessage } from "@/lib/mail";

const TAG = "lctest" + Math.random().toString(36).slice(2, 8);
const mail = (n: string) => `${TAG}_${n}@example.test`;
const status = async (p: Promise<unknown>) => {
  try {
    await p;
    return 200;
  } catch (e) {
    if (e instanceof HttpError) return e.status;
    throw e;
  }
};

afterAll(async () => {
  await db.loginCode.deleteMany({ where: { emailHash: { in: ["a", "b", "c", "d", "e", "f"].map((n) => emailKey(mail(n))) } } });
  await db.user.deleteMany({ where: { email: { startsWith: TAG } } });
  await db.$disconnect();
});

describe("login code primitives", () => {
  it("generates 6-digit codes", () => {
    for (let i = 0; i < 200; i++) expect(newCode()).toMatch(/^\d{6}$/);
  });
  it("binds the hash to the email and never stores the code", () => {
    expect(codeHash("a@x.test", "123456")).not.toBe(codeHash("b@x.test", "123456"));
    expect(codeHash("A@X.test", "123456")).toBe(codeHash("a@x.test", "123456"));
    expect(codeHash("a@x.test", "123456")).not.toContain("123456");
  });
  it("compares hashes in constant time and rejects malformed input", () => {
    const h = codeHash("a@x.test", "123456");
    expect(sameHash(h, h)).toBe(true);
    expect(sameHash(h, codeHash("a@x.test", "123457"))).toBe(false);
    expect(sameHash(h, "")).toBe(false);
    expect(sameHash(h, "abcd")).toBe(false);
  });
  it("renders the email with the code in the subject, text and html", () => {
    const m = loginCodeMessage("042917", 10);
    expect(m.subject).toBe("Your Meet-Date-Party sign-in code: 042917");
    expect(m.text).toContain("042917");
    expect(m.text).toContain("10 minutes");
    expect(m.html).toContain("042917");
    expect(m.html).toContain("10 minutes");
  });
});

describe("login code lifecycle (db)", () => {
  it("issues once per 60 s and invalidates older codes", async () => {
    const first = await issueCode(mail("a"));
    expect(first.code).toMatch(/^\d{6}$/);
    expect(first.resendIn).toBe(60);
    const again = await issueCode(mail("a"));
    expect(again.code).toBeNull();
    expect(again.resendIn).toBeGreaterThan(0);
    const row = await db.loginCode.findFirst({ where: { emailHash: emailKey(mail("a")) } });
    expect(row?.codeHash).not.toContain(first.code!);
  });
  it("accepts the right code once (single use)", async () => {
    const { code } = await issueCode(mail("b"));
    expect(await status(consumeCode(mail("b"), code!))).toBe(200);
    expect(await status(consumeCode(mail("b"), code!))).toBe(400);
    // Signed in with it: signing out and in again right away gets a fresh code, no wait.
    const next = await issueCode(mail("b"));
    expect(next.code).toMatch(/^\d{6}$/);
    expect(await status(consumeCode(mail("b"), next.code!))).toBe(200);
  });
  it("locks the code after 5 wrong attempts, even if the right code follows", async () => {
    const { code } = await issueCode(mail("c"));
    const wrong = code === "000000" ? "111111" : "000000";
    for (let i = 0; i < CODE_MAX_ATTEMPTS; i++) expect(await status(consumeCode(mail("c"), wrong))).toBe(400);
    expect(await status(consumeCode(mail("c"), code!))).toBe(400);
    // A code used up by wrong guesses still holds back the next one for the cooldown.
    expect((await issueCode(mail("c"))).code).toBeNull();
  });
  it("rejects expired codes", async () => {
    const { code } = await issueCode(mail("d"));
    await db.loginCode.updateMany({ where: { emailHash: emailKey(mail("d")) }, data: { expiresAt: new Date(Date.now() - 1000) } });
    expect(await status(consumeCode(mail("d"), code!))).toBe(400);
  });
  it("creates a verified, pending user for a new email and verifies an existing one", async () => {
    const created = await userForVerifiedEmail(mail("e"));
    expect(created.created).toBe(true);
    expect(created.user.emailVerifiedAt).not.toBeNull();
    expect(created.user.ageConfirmedAt).toBeNull();
    await db.user.update({ where: { id: created.user.id }, data: { emailVerifiedAt: null } });
    const again = await userForVerifiedEmail(mail("e"));
    expect(again.created).toBe(false);
    expect(again.user.id).toBe(created.user.id);
    expect(again.user.emailVerifiedAt).not.toBeNull();
  });
  it("refuses suspended accounts", async () => {
    const u = await userForVerifiedEmail(mail("f"));
    await db.user.update({ where: { id: u.user.id }, data: { suspended: true } });
    expect(await status(userForVerifiedEmail(mail("f")))).toBe(403);
  });
});
