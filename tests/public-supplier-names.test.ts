import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Owner decision 2027-01-01: public pages describe suppliers by kind, never by name.
describe("public legal pages", () => {
  it.each(["privacy", "cookies", "terms"])("%s names no hosting, email, sign-in or statistics supplier", (page) => {
    const text = readFileSync(`src/app/(legal)/${page}/page.tsx`, "utf8") + readFileSync("src/lib/cookie-inventory.ts", "utf8").split("\n").filter((l) => !l.startsWith("//")).join("\n");
    expect(text).not.toMatch(/Oracle|Cloudflare|Backblaze|Resend|Brevo|PostHog|Sentry|WorkOS(?!_)/);
  });
});
