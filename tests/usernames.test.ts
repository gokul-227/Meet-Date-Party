import { readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { uniqueUsername } from "@/lib/oauth";
import { isReservedUsername } from "@/lib/usernames";

describe("reserved usernames", () => {
  it("covers every top-level route folder that could be a username", () => {
    const folders = readdirSync("src/app", { withFileTypes: true })
      .filter((d) => d.isDirectory() && /^[a-z][a-z0-9_]{2,29}$/.test(d.name))
      .map((d) => d.name);
    expect(folders).toContain("ideas");
    expect(folders.filter((f) => !isReservedUsername(f))).toEqual([]);
  });
  it("blocks page names in any case and leaves ordinary names alone", () => {
    for (const n of ["invite", "join", "ideas", "Pricing", "contact", "impressum", "admin"]) expect(isReservedUsername(n)).toBe(true);
    for (const n of ["maya", "joiner", "event_fan"]) expect(isReservedUsername(n)).toBe(false);
  });
  it("gives a new account with such an email name a suffix", async () => {
    expect(await uniqueUsername("contact", async () => false)).toMatch(/^contact_[0-9a-f]{6}$/);
    expect(await uniqueUsername("maya", async () => false)).toBe("maya");
  });
});
