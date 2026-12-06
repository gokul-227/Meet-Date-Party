import { describe, expect, it } from "vitest";
import { loginRedirect, safeNextPath } from "@/lib/login-redirect";

describe("loginRedirect (LIVE-017 / CODE-014)", () => {
  it("carries a same-origin next", () => {
    expect(loginRedirect("/dating/discover")).toBe("/login?next=%2Fdating%2Fdiscover");
    expect(loginRedirect("/messages")).toBe("/login?next=%2Fmessages");
  });
  it("drops unsafe or pointless next values", () => {
    for (const bad of ["//evil.com", "/\\evil.com", "https://evil.com", "evil", "", null, undefined, "/a\nb", "/login", "/login?next=/x"])
      expect(loginRedirect(bad as string)).toBe("/login");
    expect(safeNextPath("/x".padEnd(3000, "x"))).toBeNull();
  });
});
