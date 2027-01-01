import { readFileSync, statSync } from "node:fs";
import { expect, it } from "vitest";
import { HEAD_ART } from "@/components/artwork/head-art";

it("ships a small original drawing for every head-art name", () => {
  for (const name of HEAD_ART) {
    const file = `public/art/head-${name}.svg`;
    expect(statSync(file).size, file).toBeLessThan(40_000);
    expect(readFileSync(file, "utf8")).toMatch(/^<svg [^>]*viewBox="0 0 320 200"/);
  }
});

it("gives the main pages a coloured head with a picture", () => {
  const pages = [
    "src/components/discovery/ev-discover.tsx",
    "src/components/discovery/nightlife.tsx",
    "src/components/hubs/cities-hub.tsx",
    "src/components/hubs/communities-hub.tsx",
    "src/components/discovery/venues.tsx",
    "src/components/discovery/discover.tsx",
    "src/components/go-together/landing.tsx",
    "src/app/ideas/page.tsx",
    "src/components/pricing/pricing-view.tsx",
  ];
  for (const p of pages) expect(readFileSync(p, "utf8"), p).toMatch(/<HeadArt name="/);
});

it("keeps head text readable: the tint is declared in both themes", () => {
  const tokens = readFileSync("src/app/tokens.css", "utf8");
  expect(tokens.match(/--head-tint:/g)?.length).toBe(3);
  expect(tokens.match(/--cat-violet-fg:/g)?.length).toBe(3);
});

it("home hero: gradient banner, one main action, true facts and an example picture", () => {
  const src = readFileSync("src/components/landing.tsx", "utf8");
  expect(src).toContain('className="pub-hero__banner"');
  expect(src.match(/pub-hero__cta/g)?.length).toBe(1);
  expect(src).toMatch(/<figcaption>Example<\/figcaption>/);
  expect(statSync("public/art/hero-home.svg").size).toBeLessThan(120_000);
  const css = readFileSync("src/app/landing.css", "utf8");
  expect(css).toMatch(/\.pub-hero__banner \{[^}]*var\(--hero-gradient\)/);
});

it("dating for visitors opens on a vivid hero, not a blank white box", () => {
  const src = readFileSync("src/app/dating/[[...slug]]/page.tsx", "utf8");
  expect(src).toContain('className="pk-hero pk-hero--vivid"');
  expect(src).toContain('<HeadArt name="dating"');
});

it("community cards without a cover show a photo, or the category drawing on its colour", () => {
  const src = readFileSync("src/components/hubs/communities-hub.tsx", "utf8");
  expect(src).toMatch(/photo \? <RemoteImg src=\{photo\}.*: <TopicArt topic=/);
  const css = readFileSync("src/components/hubs/hubs.css", "utf8");
  expect(css).toMatch(/\.hub-comm-banner__cover \{[^}]*background: var\(--cat-grad/);
});

it("empty states draw their picture again, and the empty dating deck is tinted", async () => {
  const { renderToStaticMarkup } = await import("react-dom/server");
  const { createElement } = await import("react");
  const { EmptyArt } = await import("@/components/artwork/empty-art");
  expect(renderToStaticMarkup(createElement(EmptyArt, { name: "chat" }))).toMatch(/^<svg class="mdp-art ui-empty__art"/);
  expect(readFileSync("src/app/dating.css", "utf8")).toMatch(/\.dt-deck-empty \{[^}]*var\(--head-tint\)/);
});

it("legal and help pages open on a tinted head with a drawing", async () => {
  const src = readFileSync("src/app/(legal)/legal-article.tsx", "utf8");
  expect(src).toMatch(/child\.type === "h1"[\s\S]*className="legal-head"[\s\S]*<HeadArt name=\{art\}/);
  expect(readFileSync("src/app/(legal)/safety/page.tsx", "utf8")).toContain('<LegalArticle art="safety">');
});

it("no browser disclosure triangles: summaries get the product chevron", () => {
  const css = readFileSync("src/components/ui/ui.css", "utf8");
  expect(css).toContain(":where(summary)::-webkit-details-marker { display: none; }");
  expect(css).toMatch(/:where\(summary\):not\(:has\(svg\)\)::after \{[^}]*--icon-chevron/);
});

it("Explore everything: each group has its own category colour; 404 shows a drawing", () => {
  const src = readFileSync("src/components/everything/everything.tsx", "utf8");
  expect(src).toContain("data-tone={TONES[g.id]");
  const css = readFileSync("src/components/everything/everything.css", "utf8");
  for (const t of ["pink", "orange", "violet", "blue", "green", "amber"]) expect(css).toContain(`[data-tone="${t}"] .evr-item__ico`);
  expect(readFileSync("src/app/not-found.tsx", "utf8")).toContain('className="recovery-art"');
});

it("form controls are the product's own: checkbox, radio, select and file chooser", () => {
  const css = readFileSync("src/app/globals.css", "utf8");
  expect(css).toMatch(/:where\(input\[type="checkbox"\]:not\(\.adm-switch\), input\[type="radio"\]\) \{[^}]*appearance: none/);
  expect(css).toMatch(/:where\(select:not\(\[multiple\]\):not\(\[size\]\)\) \{[^}]*background-image: var\(--select-chevron\) !important/);
  expect(css).toContain('::file-selector-button');
  expect(readFileSync("src/app/tokens.css", "utf8").match(/--select-chevron:/g)?.length).toBe(3);
});

it("organiser and artist pages get a gradient cover band; account heads and Add a place carry a drawing", () => {
  const css = readFileSync("src/app/discovery-events.css", "utf8");
  expect(css).toMatch(/\.ev-profile::before \{[^}]*var\(--hero-gradient-vivid\)/);
  expect(statSync("public/art/confetti.svg").size).toBeLessThan(40_000);
  expect(readFileSync("src/components/account/pages.tsx", "utf8")).toMatch(/<header className="acc-head">[\s\S]*<HeadArt name=\{art\}/);
  expect(readFileSync("src/components/discovery/venues.tsx", "utf8").match(/<HeadArt name="places"/g)?.length).toBe(3);
});

it("people without a photo get coloured initials, stable per name", async () => {
  const { avatarTone } = await import("@/components/ui/avatar");
  expect(avatarTone("Alex Tester")).toBe(avatarTone("Alex Tester"));
  const tones = new Set(["Alex", "Maya Chen", "Sam", "Jo", "Robin", "Kai", "Lee", "Noor"].map(avatarTone));
  expect(tones.size).toBeGreaterThan(2);
  const css = readFileSync("src/components/ui/ui.css", "utf8");
  expect(css).toContain('.ui-avatar[data-tone="violet"] { background: linear-gradient(var(--cat-violet-soft), var(--cat-violet-soft)), var(--surface); color: var(--cat-violet-fg); }');
});

it("dating main pages (profile, membership, safety, likes, matches) have a tinted head with a drawing", () => {
  const app = readFileSync("src/components/dating/dating-app.tsx", "utf8");
  expect(app).toMatch(/<header className="page-heading">[\s\S]*<HeadArt name=\{art\}/);
  expect(app).toContain('art="safety"');
  expect(readFileSync("src/components/dating/likes.tsx", "utf8")).toContain('art="dating"');
  expect(readFileSync("src/components/dating/matches.tsx", "utf8")).toContain('art="dating"');
});

it("community category chips carry their category colour in both themes", () => {
  expect(readFileSync("src/components/hubs/communities-hub.tsx", "utf8")).toContain('"--cat-dark": categoryStyle(c).colorDark');
  expect(readFileSync("src/components/hubs/hubs.css", "utf8")).toContain("color: light-dark(var(--cat), var(--cat-dark))");
});
