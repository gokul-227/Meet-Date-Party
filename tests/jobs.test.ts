import { describe, expect, it } from "vitest";
import { jobAuthorized } from "@/lib/jobs/auth";
import { isDue, type Unit } from "@/lib/jobs/refresh";

const secret = "s".repeat(48);
const req = (h?: string) => new Request("http://x/api/jobs/run", { method: "POST", headers: h ? { authorization: h } : {} });

describe("job auth", () => {
  it("accepts only the exact bearer secret", () => {
    expect(jobAuthorized(req(`Bearer ${secret}`), secret)).toBe(true);
    expect(jobAuthorized(req(`Bearer ${secret}x`), secret)).toBe(false);
    expect(jobAuthorized(req(secret), secret)).toBe(false);
    expect(jobAuthorized(req(), secret)).toBe(false);
  });
  it("is disabled without a long secret", () => {
    expect(jobAuthorized(req("Bearer "), "")).toBe(false);
    expect(jobAuthorized(req("Bearer short"), "short")).toBe(false);
  });
});

describe("unit scheduling", () => {
  const now = new Date("2026-12-15T12:00:00Z");
  const hourly: Unit = { key: "a", sourceKey: "a", params: {}, minIntervalMs: 3600_000 };
  const monthly: Unit = { ...hourly, minIntervalMs: "month" };
  it("respects the source interval", () => {
    expect(isDue(hourly, undefined, now)).toBe(true);
    expect(isDue(hourly, new Date(now.getTime() - 1800_000), now)).toBe(false);
    expect(isDue(hourly, new Date(now.getTime() - 3600_000), now)).toBe(true);
  });
  it("runs SerpApi units once per calendar month", () => {
    expect(isDue(monthly, new Date("2026-12-01T00:00:00Z"), now)).toBe(false);
    expect(isDue(monthly, new Date("2026-11-30T23:00:00Z"), now)).toBe(true);
  });
});
