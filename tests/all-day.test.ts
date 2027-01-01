import { it, expect } from "vitest";
import { isAllDay } from "@/lib/all-day";
import { buildIcs } from "@/lib/discovery/events-ics";

it("exports local calendar dates across the spring clock change", () => {
  const startsAt = new Date("2026-03-28T23:00Z");
  const e = { startsAt, timezone: "Europe/Berlin", endsAt: null, sourceKey: "feed" };
  expect(isAllDay(e)).toBe(true);
  expect(isAllDay({ ...e, sourceKey: null })).toBe(false);
  const ics = buildIcs({ ...e, allDay: true, endsAt: new Date("2026-03-29T21:59Z"), id:"a", title:"Art", description:"", location:"", url:"", recurrence:"", status:"PUBLISHED", updatedAt: startsAt });
  expect(ics).toContain("DTSTART;VALUE=DATE:20260329\r\nDTEND;VALUE=DATE:20260330");
});

import { effectiveEnd, longRunning } from "@/lib/all-day";
it("ends at six hours or the next local midnight", () => {
  const e = { startsAt: new Date("2026-03-28T23:00Z"), timezone: "Europe/Berlin", endsAt: null };
  expect(effectiveEnd(e)).toEqual(new Date("2026-03-29T05:00Z"));
  expect(effectiveEnd({ ...e, tags: ["all-day"] })).toEqual(new Date("2026-03-29T22:00Z"));
  expect(longRunning({ ...e, endsAt: new Date(+e.startsAt + 14 * 86400000) })).toBe(false);
  expect(longRunning({ ...e, endsAt: new Date(+e.startsAt + 14 * 86400000 + 1) })).toBe(true);
});

import { timeNotGiven } from "@/lib/all-day";
import { dayOnlyLabel } from "@/lib/day-only";
it("says All day when the source says so and Time not given when it only gave a date", () => {
  const midnight = { startsAt: new Date("2026-06-01T22:00Z"), timezone: "Europe/Berlin", endsAt: null };
  expect(timeNotGiven({ ...midnight, tags: ["all-day"], sourceKey: "ical" })).toBe(false);
  expect(timeNotGiven({ ...midnight, tags: [], sourceKey: "feed" })).toBe(true);
  expect(timeNotGiven({ ...midnight, tags: [], sourceKey: null })).toBe(false);
  expect(dayOnlyLabel({ timeNotGiven: true })).toBe("Time not given");
  expect(dayOnlyLabel({})).toBe("All day");
});
