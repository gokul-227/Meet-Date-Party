import { describe, expect, it } from "vitest";
import { plainEventText } from "@/lib/plain-event-text";

describe("plainEventText", () => {
  it("removes Textile headings and Markdown/ Textile emphasis and links", () => {
    expect(plainEventText("h3. Welcome\n\nh4. Music\n*friends* and **people** with [tickets](https://example.test)"))
      .toBe("Welcome\n\nMusic\nfriends and people with tickets");
  });
});
