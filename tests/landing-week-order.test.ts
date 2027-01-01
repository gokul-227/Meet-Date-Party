import { expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ headers: async () => new Headers(), cookies: async () => ({ get: () => undefined }) }));
vi.mock("@/lib/city-suggest", () => ({ suggestCity: async () => ({ slug: "berlin-de", name: "Berlin", week: 3 }), liveCities: async () => [] }));
// The ranking returns its best picks first, not in date order.
const at = (d: string) => ({ slug: d, title: "E " + d, startsAt: new Date(d) });
vi.mock("@/lib/things-to-do-server", () => ({ loadLandingEvents: async () => [at("2027-01-04T20:00Z"), at("2027-01-01T22:00Z"), at("2027-01-02T09:00Z")] }));

const { load } = await import("@/components/onboarding/landing-live");

it("lists this week's picks by date and time", async () => {
  const { picks } = await load();
  expect(picks.map((p) => p.slug)).toEqual(["2027-01-01T22:00Z", "2027-01-02T09:00Z", "2027-01-04T20:00Z"]);
});
