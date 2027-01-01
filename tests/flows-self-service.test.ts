// Self-service gaps from the flows review: places can be reported (B2), the support page no longer sends
// people to email for things the product does (B2, B13), and wanting company is one tap (B5).
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

it("places have a Report button that the server accepts (B2)", () => {
  expect(readFileSync("src/components/discovery/venues.tsx", "utf8")).toContain('<ReportButton targetType="VENUE" targetId={v.id} />');
  expect(readFileSync("src/components/safety/report-or-block.tsx", "utf8")).toContain('VENUE: "this place"');
  expect(readFileSync("src/lib/discovery/handlers/admin.ts", "utf8")).toMatch(/REPORT_TARGETS = \[[^\]]*"VENUE"/);
});

it("the support page points to Report and to Settings instead of email (B2, B13)", () => {
  const src = readFileSync("src/app/(legal)/support/page.tsx", "utf8");
  expect(src).not.toContain("For an event, venue, community or message, email us");
  expect(src).not.toContain("or email us a privacy request");
  expect(src).toContain("Report decisions");
  expect(src).toContain("download it or delete your account yourself");
});

it("one button turns on Go Together, RSVPs and marks looking for company (B5)", () => {
  const src = readFileSync("src/components/discovery/outing/event-companions.tsx", "utf8");
  expect(src).toContain("I want company for this event");
  expect(src).toContain('act.run("profile/me", { showInGoTogether: true })');
  expect(src).toContain("lookingForCompany: true");
});

it("the opening-hours example shown on the place form is understood, past midnight too (B8)", async () => {
  const { isOpenAt } = await import("@/lib/discovery/venues-hours");
  expect(readFileSync("src/components/discovery/venues.tsx", "utf8")).toContain("Tu-Sa 18:00-02:00");
  // 2026-12-08 is a Tuesday.
  expect(isOpenAt("Tu-Sa 18:00-02:00", new Date("2026-12-08T20:00:00Z"), "UTC")).toBe(true);
  expect(isOpenAt("Tu-Sa 18:00-02:00", new Date("2026-12-09T01:00:00Z"), "UTC")).toBe(true);
  expect(isOpenAt("Tu-Sa 18:00-02:00", new Date("2026-12-07T20:00:00Z"), "UTC")).toBe(false);
});

it("the place form suggests addresses from places we already list, with no outside service (B8)", () => {
  const src = readFileSync("src/components/discovery/venues.tsx", "utf8");
  expect(src).toContain("function AddressSuggestions(");
  expect(src).toMatch(/api<ListResp>\(`venues\?\$\{new URLSearchParams\(\{ city, q, limit: "6" \}\)\}`\)/);
  expect(src).toContain("setPin({ lat: s.lat, lng: s.lng })");
  expect(src).not.toMatch(/nominatim|geocod|mapbox|googleapis/i);
});
