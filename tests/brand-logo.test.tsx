// The owner's logo is used everywhere the product shows its brand: light file in light theme, night file in dark.
import { readFileSync, existsSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { BrandLogo } from "@/components/ui/brand-logo";

it("renders both theme files at 1x and 2x, decorative, with a fixed size", () => {
  const html = renderToStaticMarkup(<BrandLogo />);
  expect(html).toContain('src="/brand/logo-light-40.webp"');
  expect(html).toContain("/brand/logo-light-80.webp 2x");
  expect(html).toContain('src="/brand/logo-dark-40.webp"');
  expect(html).toContain('aria-hidden="true"');
  expect(html).toContain('width="40"');
});

it("ships every logo size the product needs", () => {
  for (const f of [
    "brand/logo-light-40.webp", "brand/logo-light-80.webp", "brand/logo-dark-40.webp", "brand/logo-dark-80.webp",
    "brand/logo-light-192.png", "brand/logo-light-512.png", "brand/logo-dark-192.png", "brand/logo-dark-512.png",
    "brand/favicon-32.png", "brand/favicon-48.png", "brand/logo-email-96.png", "brand/share-1200x630.png",
    "icon-192.png", "icon-512.png", "icon-maskable-512.png", "apple-touch-icon.png",
  ])
    expect(existsSync("public/" + f), f).toBe(true);
});

it("replaces the drawn heart marks in the top bars, footer and staff console", () => {
  for (const f of ["src/components/social-shell.tsx", "src/components/public-bar.tsx", "src/components/ui/public-header.tsx", "src/components/public/kit.tsx", "src/components/admin/console.tsx", "src/components/admin/staff-login.tsx", "src/components/admin/staff-verify.tsx"]) {
    const src = readFileSync(f, "utf8");
    expect(src, f).toContain("<BrandLogo");
    expect(src, f).not.toMatch(/brand__mark|ui-pubbar__mark/);
  }
});

it("swaps the files with the theme, the same way the colour tokens do", () => {
  const css = readFileSync("src/components/ui/ui.css", "utf8");
  expect(css).toMatch(/:root\[data-theme="dark"\] \.brand-logo__dark \{\s*display: block/);
  expect(css).toMatch(/prefers-color-scheme: dark\)[^@]*:root:not\(\[data-theme="light"\]\) \.brand-logo__light \{\s*display: none/);
});

it("uses the party pink accent, not the old raspberry or the blue", () => {
  const tokens = readFileSync("src/app/tokens.css", "utf8");
  expect(tokens).toMatch(/--brand: var\(--pink-600\)/);
  expect(tokens).toContain("--pink-600: #e4004f");
  expect(tokens).not.toMatch(/#0866ff/i);
  expect(tokens).not.toMatch(/raspberry|#d6246e/i);
  expect(readFileSync("src/app/admin-console.css", "utf8")).not.toMatch(/#d6246e|#ba1c5e/i);
});
