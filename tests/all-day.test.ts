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
