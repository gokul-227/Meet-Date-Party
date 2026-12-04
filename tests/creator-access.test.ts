import { describe, it, expect, vi } from "vitest";
vi.mock("@/lib/db", () => ({ db: {} }));
import { decideAccess, tierGrants } from "@/lib/discovery/creator-access";

const future = new Date(Date.now() + 86400000);
const past = new Date(Date.now() - 1000);
const sub = (priceCents: number, status = "ACTIVE", end: Date | null = future) => ({ priceCents, status, currentPeriodEnd: end });
const base = { isOwnerOrAdmin: false, tierPriceCents: null, ppvPriceCents: null, subscription: null, purchaseStatus: null };

describe("tier access rule: active subscription with priceCents >= tier price", () => {
  it("grants equal and higher priced active subscriptions, including canceled-but-unexpired", () => {
    expect(tierGrants(sub(1000), 1000)).toBe(true);
    expect(tierGrants(sub(2500), 1000)).toBe(true);
    expect(tierGrants(sub(1000, "CANCELED"), 1000)).toBe(true);
  });
  it("denies cheaper, expired, pending and missing subscriptions", () => {
    expect(tierGrants(sub(999), 1000)).toBe(false);
    expect(tierGrants(sub(5000, "ACTIVE", past), 1000)).toBe(false);
    expect(tierGrants(sub(5000, "PENDING"), 1000)).toBe(false);
    expect(tierGrants(sub(5000, "EXPIRED"), 1000)).toBe(false);
    expect(tierGrants(null, 1000)).toBe(false);
  });
});

describe("decideAccess", () => {
  it("leaves ungated posts to canRead and always allows owner/admin", () => {
    expect(decideAccess(base)).toBe(true);
    expect(decideAccess({ ...base, isOwnerOrAdmin: true, tierPriceCents: 9999, ppvPriceCents: 500 })).toBe(true);
  });
  it("tier-gated posts need a qualifying subscription", () => {
    expect(decideAccess({ ...base, tierPriceCents: 1500, subscription: sub(1000) })).toBe(false);
    expect(decideAccess({ ...base, tierPriceCents: 1500, subscription: sub(1500) })).toBe(true);
  });
  it("PPV posts need a SUCCEEDED purchase; pending, failed and refunded grant nothing", () => {
    for (const s of [null, "PENDING", "FAILED", "REFUNDED"]) expect(decideAccess({ ...base, ppvPriceCents: 500, purchaseStatus: s })).toBe(false);
    expect(decideAccess({ ...base, ppvPriceCents: 500, purchaseStatus: "SUCCEEDED" })).toBe(true);
  });
  it("a PPV subscription alone does not unlock a PPV-only post", () => {
    expect(decideAccess({ ...base, ppvPriceCents: 500, subscription: sub(99999) })).toBe(false);
  });
  it("tier + PPV posts unlock with either path", () => {
    const g = { ...base, tierPriceCents: 2000, ppvPriceCents: 500 };
    expect(decideAccess({ ...g, subscription: sub(2000) })).toBe(true);
    expect(decideAccess({ ...g, purchaseStatus: "SUCCEEDED" })).toBe(true);
    expect(decideAccess({ ...g, subscription: sub(1000), purchaseStatus: "PENDING" })).toBe(false);
  });
});
