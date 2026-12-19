import { describe, expect, it } from "vitest";
import { label } from "@/components/discovery/soc-ui";

describe("label", () => {
  it("writes enum values as sentence case", () => {
    expect(label("NIGHTLIFE")).toBe("Nightlife");
    expect(label("ARTS_AND_CULTURE")).toBe("Arts and culture");
  });
  it("keeps abbreviations in capitals", () => {
    expect(label("AI")).toBe("AI");
    expect(label("DIY_WORKSHOP")).toBe("DIY workshop");
  });
});
