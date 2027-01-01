import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { DayGroupedList } from "@/components/discovery/ev-list";
import type { EventCardT } from "@/components/discovery/ev-common";

const card = (id: string, startsAt: string, longRunning = false): EventCardT => ({
  id, slug: id, title: `Event ${id}`, category: "concert", genres: [], longRunning, startsAt, endsAt: null, timezone: "Europe/Berlin",
  city: null, venue: null, venueName: "Hall", address: "", isFree: true, priceMinCents: null, priceMaxCents: null, currency: "EUR",
  imageUrl: "", isAdult: false, status: "PUBLISHED", visibility: "PUBLIC", recurrence: "", organizer: null, artists: [],
  source: { kind: "user", label: "" }, counts: { going: 0, interested: 0 },
});

it("puts events running over 14 days under Ongoing, after every day", () => {
  const html = renderToStaticMarkup(
    <DayGroupedList signedIn={false} items={[card("expo", "2026-12-01T09:00:00Z", true), card("gig", "2027-01-02T20:00:00Z")]} />,
  );
  expect(html.indexOf("Event gig")).toBeLessThan(html.indexOf("Event expo"));
  expect(html).toContain('aria-label="Ongoing"');
  expect(html.match(/aria-label="Ongoing"[\s\S]*/)?.[0]).toContain("Event expo");
});
