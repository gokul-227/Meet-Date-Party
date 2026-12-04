import { describe, it, expect, vi } from "vitest";
vi.mock("@/lib/db", () => ({ db: {} }));
import { splitFee, summarize, availableForPayout, clampFeePercent } from "@/lib/discovery/creator-earnings";

describe("fee math", () => {
  it("defaults to 20% and keeps gross = fee + net", () => {
    expect(splitFee(1000, 20)).toEqual({ grossCents: 1000, feeCents: 200, netCents: 800 });
    expect(splitFee(999, 20)).toEqual({ grossCents: 999, feeCents: 200, netCents: 799 });
    expect(splitFee(1, 20)).toEqual({ grossCents: 1, feeCents: 0, netCents: 1 });
    expect(splitFee(0, 20).netCents).toBe(0);
  });
  it("clamps fee percent to 0..100 and falls back to 20 for garbage", () => {
    expect(clampFeePercent(-5)).toBe(0);
    expect(clampFeePercent(150)).toBe(100);
    expect(clampFeePercent("x")).toBe(20);
    expect(splitFee(1000, 150).netCents).toBe(0);
  });
  it("summarizes subscriptions, PPV and tips by month", () => {
    const s = summarize(
      [
        { source: "SUBSCRIPTION", amountCents: 1000, at: new Date("2026-11-03T00:00:00Z") },
        { source: "PPV", amountCents: 500, at: new Date("2026-11-20T00:00:00Z") },
        { source: "TIP", amountCents: 333, at: new Date("2026-12-01T00:00:00Z") },
      ],
      20,
    );
    expect(s.grossCents).toBe(1833);
    expect(s.byMonth.map((m) => m.month)).toEqual(["2026-12", "2026-11"]);
    expect(s.byMonth[1]).toMatchObject({ subscriptionsCents: 1000, ppvCents: 500, tipsCents: 0, feeCents: 300, netCents: 1200 });
    expect(s.byMonth[0]).toMatchObject({ tipsCents: 333, feeCents: 67, netCents: 266 });
    expect(s.feeCents + s.netCents).toBe(s.grossCents);
  });
  it("available balance subtracts non-rejected payouts and never goes negative", () => {
    expect(availableForPayout(5000, [{ amountCents: 1000, status: "PENDING_REVIEW" }, { amountCents: 2000, status: "REJECTED" }, { amountCents: 500, status: "APPROVED" }])).toBe(3500);
    expect(availableForPayout(100, [{ amountCents: 1000, status: "APPROVED" }])).toBe(0);
  });
});
