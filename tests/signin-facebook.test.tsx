// Sign-in page in the agreed look: product name and short list on the left, a card with a divider and a
// green "Create new account" button on the right, and no year frozen into the footer (B10).
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push() {}, replace() {}, refresh() {} }), usePathname: () => "/login", useSearchParams: () => new URLSearchParams() }));

async function render(route: string) {
  const { AuthPanel } = await import("@/components/account/auth");
  return renderToStaticMarkup(<AuthPanel route={route} setError={() => {}} oauthError="" oauthProviders={[]} />);
}

it("shows the logo, the name, a short list, a divider and a green Create new account button", async () => {
  const html = await render("/login");
  expect(html).toContain('class="brand-logo');
  expect(html).toContain('class="acc-auth__name"');
  expect(html).toContain('class="acc-auth__perks"');
  expect(html).toContain('class="acc-auth__or"');
  expect(html).toMatch(/class="acc-auth__create"[^>]*href="\/register"[^>]*>Create new account</);
  expect(html).toContain("Having trouble signing in?");
});

it("prints the current year, not a fixed one (B10)", async () => {
  const html = await render("/login");
  expect(html).toContain(`Meet-Date-Party · ${new Date().getFullYear()}`);
  expect(readFileSync("src/components/account/auth.tsx", "utf8")).not.toMatch(/Meet-Date-Party · 20\d\d/);
});

it("the register page links back to sign in and has no green create button", async () => {
  const html = await render("/register");
  expect(html).toContain('href="/login"');
  expect(html).not.toContain("acc-auth__create");
});

it("keeps one set of sign-in styles: the old competing layers are gone", () => {
  const css = readFileSync("src/app/public-pages.css", "utf8");
  expect(css).not.toMatch(/\.acc-auth(:has\([^)]*\))?\s+\.acc-auth__/);
  expect(css).not.toContain(".acc-entry");
  const acc = readFileSync("src/components/account/account.css", "utf8");
  expect(acc).toMatch(/\.acc-auth__create \{[^}]*background: var\(--brand-gradient-strong\)/);
  expect(acc).toMatch(/grid-template-columns: minmax\(0, 1fr\) 396px/);
});

it("notifications use All/Unread pills, messages a 360 px list with blue own bubbles, profiles a 168 px photo and 60 px tabs", () => {
  const ntf = readFileSync("src/components/pages/notifications.css", "utf8");
  expect(ntf).toMatch(/\.ntf \.ui-tab \{[^}]*border-radius: 50px/);
  expect(ntf).not.toContain("inset 3px 0 var(--brand)");
  const msg = readFileSync("src/components/pages/messages.css", "utf8");
  expect(msg).toContain("grid-template-columns: 360px minmax(0, 1fr)");
  expect(msg).toMatch(/\.msg\.is-mine \.msg__bubble \{\s*background: var\(--brand\)/);
  expect(msg).not.toContain("color-mix(in srgb, var(--brand) 13%");
  expect(readFileSync("src/components/pages/profile-page.tsx", "utf8")).toContain("<Avatar user={creator} size={168} />");
  expect(readFileSync("src/app/detail-pages.css", "utf8")).toMatch(/\.mdp-profile-tabs \.ui-tab \{\s*height: 60px/);
});
