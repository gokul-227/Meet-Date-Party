import { describe, expect, it } from "vitest";
import { eventTime, fmtDate } from "@/components/discovery/ev-common";

describe("event date formatting", () => {
  it("uses en-GB 24-hour time in the event timezone", () => {
    expect(fmtDate("2026-12-19T18:00:00.000Z", "Europe/Berlin", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })).toMatch(/19:00/);
  });
  it("labels midnight starts as all day when the event is undated or lasts a day", () => {
    expect(eventTime({ startsAt: "2026-12-18T23:00:00Z", endsAt: null, timezone: "Europe/Berlin" })).toBe("All day");
    expect(eventTime({ startsAt: "2026-12-18T23:00:00Z", endsAt: "2026-12-19T23:00:00Z", timezone: "Europe/Berlin" })).toBe("All day");
  });
  it("keeps a short midnight event's actual time", () => {
    expect(eventTime({ startsAt: "2026-12-18T23:00:00Z", endsAt: "2026-12-19T01:00:00Z", timezone: "Europe/Berlin" })).toBe("00:00");
  });
});
