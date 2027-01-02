// Source settings errors name the field and what is wrong, in words staff can act on.
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { configErrorOf, configProblem } from "@/lib/discovery/handlers/sources";

describe("configProblem", () => {
  it("says which field is empty or missing", () => {
    const r = z.object({ url: z.string().url(), citySlug: z.string().min(1), horizonDays: z.number() }).safeParse({ url: "https://example.com/a.ics", citySlug: "" });
    expect(r.success).toBe(false);
    expect(configProblem(r.error!.issues)).toBe("Check the configuration: citySlug is empty; horizonDays is missing.");
  });
  it("tells the source list when a stored calendar has no city, and nothing once it has one", () => {
    expect(configErrorOf("ical", { url: "https://example.com/a.ics", citySlug: "" })).toBe("Check the configuration: citySlug is empty.");
    expect(configErrorOf("ical", { url: "https://example.com/a.ics", citySlug: "berlin" })).toBe("");
  });
});
