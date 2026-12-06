// "All events in <city>" archive URLs (wave 4): one canonical URL per page, page 1 without a number.
import { describe, expect, it } from "vitest";
import { ARCHIVE_PAGE_SIZE, archiveHref } from "@/lib/event-archive";

describe("archiveHref", () => {
  it("builds city and topic archive URLs", () => {
    expect(archiveHref("berlin-de")).toBe("/things-to-do/berlin-de/all");
    expect(archiveHref("berlin-de", null, 1)).toBe("/things-to-do/berlin-de/all");
    expect(archiveHref("berlin-de", null, 3)).toBe("/things-to-do/berlin-de/all/3");
    expect(archiveHref("paris-fr", "concerts", 2)).toBe("/things-to-do/paris-fr/concerts/all/2");
  });
  it("keeps pages small enough to link every page from page 1", () => {
    expect(ARCHIVE_PAGE_SIZE).toBeGreaterThanOrEqual(50);
    expect(ARCHIVE_PAGE_SIZE).toBeLessThanOrEqual(150);
  });
});
