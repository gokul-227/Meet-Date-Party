import { describe, expect, it } from "vitest";
import { eventTime, fmtDate } from "@/components/discovery/ev-common";
import { isAllDay, timeNotGiven } from "@/lib/all-day";

describe("event date formatting", () => {
  it("uses en-GB 24-hour time in the event timezone", () => {
    expect(fmtDate("2026-12-19T18:00:00.000Z", "Europe/Berlin", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })).toMatch(/19:00/);
  });
  const midnight = { startsAt: new Date("2026-12-18T23:00:00Z"), timezone: "Europe/Berlin", sourceKey: "feed:1" };
  it("treats a midnight start as all day when the event is undated or lasts a day", () => {
    expect(isAllDay({ ...midnight, endsAt: null })).toBe(true);
    expect(isAllDay({ ...midnight, sourceKey: null, endsAt: new Date("2026-12-19T23:00:00Z") })).toBe(true);
    expect(timeNotGiven({ ...midnight, endsAt: null })).toBe(true);
    expect(timeNotGiven({ ...midnight, endsAt: new Date("2026-12-19T23:00:00Z") })).toBe(false);
  });
  it("keeps a short midnight event and a member's midnight event on their actual time", () => {
    expect(isAllDay({ ...midnight, endsAt: new Date("2026-12-19T01:00:00Z") })).toBe(false);
    expect(isAllDay({ ...midnight, sourceKey: null, endsAt: null })).toBe(false);
  });
  it("words the time from the all-day flags", () => {
    const e = { startsAt: "2026-12-18T23:00:00Z", endsAt: null, timezone: "Europe/Berlin" };
    expect(eventTime({ ...e, allDay: true })).toBe("All day");
    expect(eventTime({ ...e, allDay: true, timeNotGiven: true })).toBe("Time not given");
    expect(eventTime(e)).toBe("00:00");
  });
});
