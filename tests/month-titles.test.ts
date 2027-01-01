// F093: guide titles carry the current month.
import { expect, it } from "vitest";
import { monthYear } from "@/lib/seo";

it("names the month in the city's own time zone", () => {
  const newYear = new Date("2026-12-31T23:30:00Z");
  expect(monthYear(newYear, "Europe/Berlin")).toBe("January 2027");
  expect(monthYear(newYear, "America/New_York")).toBe("December 2026");
  expect(monthYear(newYear, "Not/AZone")).toBe("December 2026");
});
