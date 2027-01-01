// Trust and compliance pages (/help, /support, /community-guidelines, /cookies, /accessibility, security.txt) and the
// "Contact and legal notice" wording for /impressum (owner decision 2026-12-24).
import { createElement as element } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { LEGAL_LINKS, LEGAL_NOTICE_TITLE } from "@/lib/legal";
import { COOKIES, LOCAL_STORAGE, SESSION_STORAGE } from "@/lib/cookie-inventory";
import { isReservedUsername } from "@/lib/usernames";
import { isPublicCacheablePath } from "@/lib/edge-cache";

vi.mock("next/navigation", () => ({ usePathname: () => "/help" }));

const PAGES = {
  "/help": ["help", "Help centre"],
  "/support": ["support", "Get help"],
  "/community-guidelines": ["community-guidelines", "Community guidelines"],
  "/cookies": ["cookies", "Cookies and storage"],
  "/accessibility": ["accessibility", "Accessibility statement"],
  "/impressum": ["impressum", LEGAL_NOTICE_TITLE],
} as const;

async function render(dir: string) {
  const mod = await import(`@/app/(legal)/${dir}/page.tsx`);
  return { html: renderToStaticMarkup(element(mod.default)), metadata: mod.metadata };
}

describe("trust pages", () => {
  for (const [path, [dir, h1]] of Object.entries(PAGES)) {
    it(`${path} renders one h1, a title and only the official contact address`, async () => {
      const { html, metadata } = await render(dir);
      expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
      expect(html).toContain(`<h1>${h1}</h1>`);
      expect(metadata.alternates?.canonical).toBe(path);
      const emails = html.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g) ?? [];
      for (const e of emails) expect(e).toBe("contact@meet-date-party.com");
      expect(html).not.toMatch(/tel:|Impressum/);
    });
  }

  it("titles /impressum 'Contact and legal notice' everywhere, never Impressum", async () => {
    expect(LEGAL_NOTICE_TITLE).toBe("Contact and legal notice");
    const { metadata } = await render("impressum");
    expect(JSON.stringify(metadata.title)).toContain("Contact and legal notice");
    expect(JSON.stringify(metadata)).not.toMatch(/Impressum/);
    expect(LEGAL_LINKS.find((l) => l.href === "/impressum")?.label).toBe("Contact and legal notice");
    const auth = readFileSync("src/components/account/auth.tsx", "utf8");
    expect(auth).not.toMatch(/>\s*Impressum\s*</);
    expect(auth).toContain("{LEGAL_NOTICE_TITLE}");
  });

  it("links every trust page from the shared footer list, the sitemap and the edge cache", () => {
    const sitemap = readFileSync("src/lib/sitemap.ts", "utf8");
    for (const path of Object.keys(PAGES)) {
      expect(LEGAL_LINKS.some((l) => l.href === path)).toBe(true);
      expect(sitemap).toContain(`"${path.slice(1)}"`);
      expect(isPublicCacheablePath(path)).toBe(true);
      expect(isReservedUsername(path.slice(1))).toBe(true);
    }
  });

  it("help centre covers every required topic", async () => {
    const { html } = await render("help");
    for (const id of ["account", "profile", "safety", "events", "communities", "privacy", "billing"])
      expect(html).toContain(`id="${id}"`);
    expect(html).toMatch(/free during launch/i);
  });

  it("community guidelines cover 18+, consent, harassment, scams, explicit content, reporting and moderation", async () => {
    const { html } = await render("community-guidelines");
    for (const word of ["18", "consent", "harassment", "scams", "explicit", "Report", "moderator", "suspend"])
      expect(html.toLowerCase()).toContain(word.toLowerCase());
  });

  it("accessibility statement targets WCAG 2.2 AA and names known gaps", async () => {
    const { html } = await render("accessibility");
    expect(html).toContain("WCAG) 2.2 at level AA");
    expect(html).toContain('id="known-gaps"');
  });
});

describe("cookie inventory matches the code", () => {
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.(ts|tsx)$/.test(name)) files.push(p);
    }
  };
  walk("src");
  const code = files.filter((f) => !f.endsWith("cookie-inventory.ts")).map((f) => readFileSync(f, "utf8")).join("\n");
  const listed = (rows: [string, string, string][]) => rows.map((r) => r[0]).join(" ");

  it("lists every cookie the app sets", () => {
    const names = new Set<string>(["fo_session"]);
    for (const m of code.matchAll(/document\.cookie = `\$\{(\w+)\}=/g)) names.add(m[1] === "KEY" ? "mdp_city" : m[1]);
    for (const m of code.matchAll(/export const STATE_COOKIE = "([\w-]+)"/g)) names.add(m[1]);
    for (const m of code.matchAll(/flowCookieName = \(p: ProviderId\) => `([\w-]+)\$\{p\}`/g))
      for (const p of ["google", "microsoft"]) names.add(m[1] + p);
    expect(names.size).toBeGreaterThanOrEqual(5);
    for (const n of names) expect(listed(COOKIES)).toContain(n);
  });

  it("lists every fixed browser storage key", () => {
    const keys = ["mdp_theme", "mdp_city", "mdp_adult", "mdp-join-bar-dismissed", "mdp_adult_optin", "mdp:search:", "mdp-gate-intent", "mdp-gate-toast", "mdp-banner"];
    for (const k of keys) expect(code).toContain(`"${k}`);
    const all = listed(LOCAL_STORAGE) + " " + listed(SESSION_STORAGE);
    for (const k of keys) expect(all).toContain(k);
  });
});

describe("security.txt", () => {
  it("names the contact, a future expiry, language and canonical URL", () => {
    const txt = readFileSync("public/.well-known/security.txt", "utf8");
    expect(txt).toContain("Contact: mailto:contact@meet-date-party.com");
    expect(txt).toContain("Preferred-Languages: en");
    expect(txt).toContain("Canonical: https://meet-date-party.com/.well-known/security.txt");
    const expires = Date.parse(/Expires: (\S+)/.exec(txt)?.[1] ?? "");
    expect(expires).toBeGreaterThan(Date.parse("2027-06-01"));
    expect(expires - Date.parse("2026-12-24")).toBeLessThanOrEqual(366 * 86400000);
  });
});

describe("terms of service account section", () => {
  it("gives advice about sign-in codes, not passwords (accounts have no password)", async () => {
    const { html } = await render("terms");
    const section = html.split(/<h2[^>]*>2. Your account<\/h2>/)[1].split("<h2")[0];
    expect(section).not.toMatch(/password secret/i);
    expect(section).toMatch(/sign-in code/i);
    expect(section).toMatch(/never share a sign-in code/i);
  });
});
