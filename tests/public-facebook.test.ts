// Public pages, right column and emails in the agreed look: red event dates, panels edge to edge on phones,
// guide pages keep their links, emails carry the logo and the blue accent.
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

it("shows event dates in red on small event tiles and in the right column", () => {
  expect(readFileSync("src/components/onboarding/onboarding.css", "utf8")).toContain(".hfy-ev time { color: var(--event-date);");
  expect(readFileSync("src/app/social.css", "utf8")).toMatch(/\.mdp-rail-event__text small \{\s*color: var\(--event-date\);/);
});

it("runs landing and city guide panels edge to edge on phones, with text kept off the screen edge", () => {
  expect(readFileSync("src/app/landing.css", "utf8")).toMatch(/@media \(max-width: 680px\) \{\s*\.pub-home \.pub-panel \{\s*margin-inline: -12px;\s*border-radius: 0;/);
  const pub = readFileSync("src/app/public-pages.css", "utf8");
  expect(pub).toMatch(/@media \(max-width: 680px\) \{\s*\.ttd-body \{\s*padding-inline: 0;/);
  expect(pub).toContain(".ttd-main :is(.ttd-crumbs, .ttd-pills, .ttd-count, .ttd-more)");
});

it("keeps the city guide breadcrumb and links in the markup", () => {
  const src = readFileSync("src/app/things-to-do/landing.tsx", "utf8");
  expect(src).toContain('className="ttd-crumbs" aria-label="Breadcrumb"');
  expect(src).toContain("ttd-linklist");
});

it("emails use the logo and the pink accent", () => {
  const mail = readFileSync("src/lib/mail.ts", "utf8");
  expect(mail).toContain("/brand/logo-email-96.png");
  expect(mail).toContain("${BRAND.fill}");
  expect(mail).not.toMatch(/#0866ff|#0756d6/i);
});
