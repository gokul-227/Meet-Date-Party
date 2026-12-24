import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ headers: async () => new Headers(), cookies: async () => ({ get: () => undefined }) }));
vi.mock("@/lib/city-suggest", () => ({
  suggestCity: async () => ({ slug: "berlin-de", name: "Berlin", week: 0 }),
  liveCities: async () => [],
}));
vi.mock("@/lib/things-to-do-server", () => ({ loadLandingEvents: async () => [] }));

const { LandingLive } = await import("@/components/onboarding/landing-live");

// Launch reality: the visitor's city has nothing listed and no city has events this week.
it("offers first-mover actions in the visitor's own city and hides the empty city list", async () => {
  const html = renderToStaticMarkup(await LandingLive());
  expect(html).toContain("No events listed in Berlin this week");
  for (const href of ["/go-together/new?city=berlin-de", "/events/new", "/venues/new", "/cities"]) {
    expect(html).toContain(`href="${href}"`);
  }
  expect(html).not.toContain("Popular cities");
  expect(html).not.toContain("No cities to show yet");
});
