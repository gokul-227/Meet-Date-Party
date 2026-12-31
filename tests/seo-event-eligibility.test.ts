import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ db: {}, prisma: {} }));
const { eligibleEvent } = await import("@/lib/seo");

const now = new Date("2027-01-01T12:00:00Z");
const base = {
  visibility: "PUBLIC", isAdult: false, venue: null, venueName: "Hall", address: "",
  status: "PUBLISHED", title: "Salsa night", description: "Live band and lessons.",
  startsAt: new Date("2027-01-02T20:00:00Z"), endsAt: null,
};
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const ok = (over: object) => eligibleEvent({ ...base, ...over } as any, now);

describe("event rich-result eligibility", () => {
  it("accepts a public, published, upcoming event with real content", () => expect(ok({})).toBe(true));
  it.each([
    ["cancelled", { status: "CANCELED" }],
    ["private", { visibility: "PRIVATE" }],
    ["adult", { isAdult: true }],
    ["ended", { startsAt: new Date("2026-12-31T20:00:00Z") }],
    ["no venue", { venueName: " " }],
    ["blank title", { title: "  " }],
    ["formatting-only description", { description: "h2. \n> " }],
  ])("rejects %s events", (_n, over) => expect(ok(over)).toBe(false));
});
