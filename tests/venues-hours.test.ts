import { describe, it, expect } from "vitest";
import { parseOpeningHours, isOpenAt, describeWeek } from "@/lib/discovery/venues-hours";

// 2026-12-07 is a Monday.
const utc = (d: string) => new Date(d + "Z");

describe("opening_hours evaluator", () => {
  it("handles 24/7", () => {
    expect(isOpenAt("24/7", utc("2026-12-09T03:00:00"), "UTC")).toBe(true);
    expect(describeWeek("24/7")![0].text).toBe("Open 24 hours");
  });
  it("handles weekday ranges and day lists", () => {
    const h = "Mo-Fr 09:00-17:00; Sa,Su 10:00-14:00";
    expect(isOpenAt(h, utc("2026-12-07T10:00:00"), "UTC")).toBe(true);
    expect(isOpenAt(h, utc("2026-12-07T17:00:00"), "UTC")).toBe(false);
    expect(isOpenAt(h, utc("2026-12-12T13:59:00"), "UTC")).toBe(true);
    expect(isOpenAt(h, utc("2026-12-12T09:00:00"), "UTC")).toBe(false);
  });
  it("lets later rules override and supports off", () => {
    const h = "Mo-Su 08:00-20:00; We off";
    expect(isOpenAt(h, utc("2026-12-09T12:00:00"), "UTC")).toBe(false);
    expect(isOpenAt(h, utc("2026-12-10T12:00:00"), "UTC")).toBe(true);
  });
  it("handles overnight spans into the next day", () => {
    const h = "Fr,Sa 23:00-05:00";
    expect(isOpenAt(h, utc("2026-12-12T02:00:00"), "UTC")).toBe(true); // Saturday early = Friday night
    expect(isOpenAt(h, utc("2026-12-13T04:59:00"), "UTC")).toBe(true); // Sunday early = Saturday night
    expect(isOpenAt(h, utc("2026-12-14T02:00:00"), "UTC")).toBe(false); // Monday early
    expect(isOpenAt("Th 22:00-28:00", utc("2026-12-11T03:00:00"), "UTC")).toBe(true);
  });
  it("supports multiple spans and comma-separated rules", () => {
    const h = "Mo-Fr 12:00-14:30,18:00-23:00, Sa 18:00-23:00";
    expect(isOpenAt(h, utc("2026-12-08T15:00:00"), "UTC")).toBe(false);
    expect(isOpenAt(h, utc("2026-12-08T19:00:00"), "UTC")).toBe(true);
    expect(isOpenAt(h, utc("2026-12-12T19:00:00"), "UTC")).toBe(true);
    expect(isOpenAt(h, utc("2026-12-13T19:00:00"), "UTC")).toBe(false);
  });
  it("evaluates in the venue's timezone", () => {
    // 08:30 UTC = 09:30 in Berlin (CET)
    expect(isOpenAt("Mo-Fr 09:00-17:00", utc("2026-12-07T08:30:00"), "Europe/Berlin")).toBe(true);
    expect(isOpenAt("Mo-Fr 09:00-17:00", utc("2026-12-07T08:30:00"), "UTC")).toBe(false);
  });
  it("returns null for unparseable or empty values", () => {
    for (const h of ["", "sunrise-sunset", "Jan-Mar Mo 10:00-12:00", "Mo 25:00-26:00", "by appointment", "Mo-Fr 09:00-17:00 || \"call\""])
      expect(parseOpeningHours(h)).toBeNull();
    expect(isOpenAt("whenever", new Date(), "UTC")).toBeNull();
    expect(parseOpeningHours("Mo-Fr 10:00-18:00; PH off")).not.toBeNull();
  });
});
