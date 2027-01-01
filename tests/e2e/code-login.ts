// Passwordless sign-in helpers for e2e tests.
import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { expect, type APIRequestContext, type Page } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
try {
  process.loadEnvFile();
} catch {}
const origin = process.env.E2E_BASE_URL ?? "http://127.0.0.1:3100";
const sha = (v: string) => createHash("sha256").update(v).digest("hex");
let db: PrismaClient | undefined;

/** Seeds a known code (same hashing as src/lib/login-code.ts), bypassing the mailbox and resend cooldown. */
export async function seedCode(email: string, code = "246810") {
  db ??= new PrismaClient();
  const e = email.trim().toLowerCase();
  await db.loginCode.create({
    data: {
      emailHash: sha("login-email:" + e),
      codeHash: sha(`login-code:${e}:${code}`),
      expiresAt: new Date(Date.now() + 600000),
    },
  });
  return code;
}

/** Signs in through the real verify endpoint. */
export async function codeLogin(ctx: APIRequestContext, email: string) {
  const code = await seedCode(email);
  const r = await ctx.post("/api/auth/code/verify", { data: { email, code }, headers: { origin } });
  expect(r.status(), await r.text()).toBe(200);
  return r.json();
}

/** Staff sign-in: the code sign-in, then the staff console confirmation code (F054, key "stepup:<email>"). */
export async function staffLogin(ctx: APIRequestContext, email: string) {
  const me = await codeLogin(ctx, email);
  const code = await seedCode(`stepup:${email}`, "135790");
  // Staff APIs answer only on the admin host.
  const host = process.env.ADMIN_HOST || "admin.meet-date-party.com";
  const r = await ctx.post("/api/console/session/verify", { data: { code }, headers: { origin, "x-forwarded-host": host } });
  expect(r.status(), await r.text()).toBe(200);
  return me;
}

/** Reads the newest sign-in code mailed to `email` by the dev mailbox (.local/mail). */
export async function mailedCode(email: string, since: number) {
  const dir = path.join(process.cwd(), ".local", "mail");
  let code = "";
  await expect
    .poll(async () => {
      const files = (await readdir(dir).catch(() => [] as string[]))
        .filter((f) => f.endsWith("-login-code.txt") && Number(f.split("-")[0]) >= since)
        .sort()
        .reverse();
      for (const f of files) {
        const text = await readFile(path.join(dir, f), "utf8");
        if (text.startsWith(`To: ${email}\n`)) {
          code = text.match(/^\s{4}(\d{6})$/m)?.[1] ?? "";
          if (code) return code;
        }
      }
      return "";
    })
    .toMatch(/^\d{6}$/);
  return code;
}

/** Full new-user path: request a code, read it from the dev mailbox, verify, then complete the profile. */
export async function signUpWithCode(ctx: APIRequestContext, email: string, username: string) {
  const since = Date.now() - 1000;
  const req = await ctx.post("/api/auth/code/request", { data: { email }, headers: { origin } });
  expect(req.status(), await req.text()).toBe(200);
  const code = await mailedCode(email, since);
  const v = await ctx.post("/api/auth/code/verify", { data: { email, code }, headers: { origin } });
  expect(v.status(), await v.text()).toBe(200);
  expect((await v.json()).next).toBe("/complete-profile");
  const done = await ctx.post("/api/auth/oauth/complete", {
    data: { username, ageConfirmed: true, termsAccepted: true },
    headers: { origin },
  });
  expect(done.status(), await done.text()).toBe(200);
  return done.json();
}

/**
 * Asks for a sign-in code through the form. Typing can land before hydration (the value is then
 * reset and the form says the address is invalid), so retry until the code step shows.
 */
export async function requestCodeInUi(page: Page, email: string) {
  const code = page.getByLabel("6-digit code", { exact: true });
  await expect(async () => {
    if (!(await code.isVisible())) {
      await page.getByLabel("Email address", { exact: true }).first().fill(email);
      await page.getByRole("button", { name: "Email me a sign-in code" }).first().click();
    }
    await expect(code).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 30_000 });
  return code;
}
