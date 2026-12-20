import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { Monogram, shortDay, signupHint, words } from "@/components/admin/kit";

describe("staff console wording", () => {
  it("makes stored names readable", () => {
    expect(words("admin.dating.report.reviewed")).toBe("Dating report reviewed");
    expect(words("fake_profile")).toBe("Fake profile");
    expect(shortDay("2026-12-20")).toBe("20 Dec");
    expect(shortDay(undefined)).toBe("");
  });
  it("uses a letter as the monogram, not the @ of a username", () => {
    expect(renderToStaticMarkup(<Monogram label="@elif" />)).toContain(">E<");
    expect(renderToStaticMarkup(<Monogram label="" />)).toContain(">?<");
  });
  it("never calls zero sign-ups above average", () => {
    expect(signupHint(0, 0)).toBe("None in the past 7 days");
    expect(signupHint(0, 14)).toContain("below the 7-day average of 2 a day");
    expect(signupHint(3, 14)).toContain("above");
  });
});
