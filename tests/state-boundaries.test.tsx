// Loading and error boundaries are hard to force in a real browser, so render each one here and check
// that it keeps the v4 contract: one page heading or busy state, a way to recover, and no drawn artwork.
import { createElement as element } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {}, prefetch: () => {} }),
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/lib/sentry-client", () => ({ captureClientError: () => {} }));

const error = Object.assign(new Error("boom"), { digest: "d1" });
const noop = () => {};

describe("error boundaries", () => {
  it("segment boundary shows an alert with a heading and a retry action", async () => {
    const { default: ErrorPage } = await import("@/app/error");
    const html = renderToStaticMarkup(element(ErrorPage, { error, retry: noop }));
    expect(html).toContain('role="alert"');
    expect(html).toMatch(/<h1[^>]*>We couldn&#x27;t load this page<\/h1>/);
    expect(html).toContain("Try again");
    expect(html).not.toMatch(/linear-gradient|<svg[^>]*role="img"/);
  });

  it("root boundary renders its own document with a heading and recovery links", async () => {
    const { default: GlobalError } = await import("@/app/global-error");
    const html = renderToStaticMarkup(element(GlobalError, { error, retry: noop }));
    expect(html).toMatch(/^<html lang="en">/);
    expect(html).toContain("<h1");
    expect(html).toContain('href="/"');
    expect(html).not.toMatch(/linear-gradient|<svg[^>]*role="img"/);
  });

  for (const [name, path] of [
    ["cities", "@/app/cities/error"],
    ["communities", "@/app/communities/error"],
  ] as const) {
    it(`${name} boundary offers a retry inside the page landmark`, async () => {
      const { default: Boundary } = await import(/* @vite-ignore */ path);
      const html = renderToStaticMarkup(element(Boundary, { error, reset: noop }));
      expect(html).toContain('id="main-content"');
      expect(html).toMatch(/Could not load/i);
      expect(html).toMatch(/<button[^>]*>/);
    });
  }
});

describe("loading states", () => {
  for (const [name, path] of [
    ["cities", "@/app/cities/loading"],
    ["communities", "@/app/communities/loading"],
  ] as const) {
    it(`${name} shows a skeleton inside the page landmark`, async () => {
      const { default: Loading } = await import(/* @vite-ignore */ path);
      const html = renderToStaticMarkup(element(Loading));
      expect(html).toContain('id="main-content"');
      expect(html).toMatch(/skel|aria-busy="true"/);
    });
  }
});
