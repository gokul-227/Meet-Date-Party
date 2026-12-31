import { describe, expect, it } from "vitest";
import {
  PLAN_BY_ID,
  PLAN_LIMIT_KEYS,
  PLANS,
  PRICING_CONTACT_EMAIL,
  PRICING_FAQ,
  formatEur,
  formatLimit,
  getPlan,
  launchCatalogue,
  planReference,
  isPlanLimitsEnforced,
  planLimit,
} from "@/lib/plans";

describe("plan catalogue", () => {
  it("defines the 6 owner-approved plans in EUR only", () => {
    expect(PLANS.map((p) => p.id)).toEqual(["free", "plus", "pro", "max", "ultra", "business"]);
    for (const plan of PLANS) {
      expect(plan.currency).toBe("EUR");
    }
    expect(PLAN_BY_ID.free.monthlyCents).toBe(0);
    expect(PLAN_BY_ID.plus.monthlyCents).toBe(299);
    expect(PLAN_BY_ID.pro.monthlyCents).toBe(599);
    expect(PLAN_BY_ID.max.monthlyCents).toBe(999);
    expect(PLAN_BY_ID.ultra.monthlyCents).toBe(1499);
    expect(PLAN_BY_ID.business.monthlyCents).toBeNull();
    expect(PLAN_BY_ID.business.contactOnly).toBe(true);
    expect(PLAN_BY_ID.business.contactEmail).toBe("contact@meet-date-party.com");
    expect(PRICING_CONTACT_EMAIL).toBe("contact@meet-date-party.com");
  });

  it("sets yearly prices to 2 months free (10x monthly) and marks paid plans free during launch", () => {
    for (const id of ["plus", "pro", "max", "ultra"] as const) {
      const p = PLAN_BY_ID[id];
      expect(p.yearlyCents).toBe(p.monthlyCents! * 10);
      expect(p.launchFree).toBe(true);
    }
    expect(PLAN_BY_ID.business.launchFree).toBe(true);
    expect(PLAN_BY_ID.free.launchFree).toBe(false);
    expect(PLAN_BY_ID.pro.recommended).toBe(true);
  });

  it("formats EUR prices and limits cleanly", () => {
    expect(formatEur(0)).toBe("€0");
    expect(formatEur(299)).toBe("€2.99");
    expect(formatEur(14990)).toBe("€149.90");
    expect(formatLimit(null)).toBe("Unlimited");
    expect(formatLimit(true)).toBe("Included");
    expect(formatLimit(false)).toBe("—");
    expect(formatLimit(0)).toBe("—");
    expect(formatLimit(5)).toBe("5");
  });

  it("defaults PLAN_LIMITS_ENFORCED to false and gives everyone full access", () => {
    expect(isPlanLimitsEnforced({})).toBe(false);
    expect(isPlanLimitsEnforced({ PLAN_LIMITS_ENFORCED: "false" })).toBe(false);
    expect(isPlanLimitsEnforced({ PLAN_LIMITS_ENFORCED: "true" })).toBe(true);

    for (const key of PLAN_LIMIT_KEYS) {
      const val = planLimit({ plan: "free" }, key, { enforced: false });
      expect(val === null || val === true).toBe(true);
    }
  });

  it("enforces per-plan limits when PLAN_LIMITS_ENFORCED is true", () => {
    expect(planLimit({ plan: "free" }, "dailyLikes", { enforced: true })).toBe(20);
    expect(planLimit({ plan: "plus" }, "dailyLikes", { enforced: true })).toBe(50);
    expect(planLimit({ plan: "pro" }, "dailyLikes", { enforced: true })).toBeNull();
    expect(planLimit({ plan: "free" }, "seeWhoLikedYou", { enforced: true })).toBe(false);
    expect(planLimit({ plan: "pro" }, "seeWhoLikedYou", { enforced: true })).toBe(true);
    expect(planLimit({ plan: "pro" }, "incognito", { enforced: true })).toBe(false);
    expect(planLimit({ plan: "max" }, "incognito", { enforced: true })).toBe(true);
    expect(planLimit({ plan: "ultra" }, "organizerTools", { enforced: true })).toBe(false);
    expect(planLimit({ plan: "business" }, "organizerTools", { enforced: true })).toBe(true);
    expect(getPlan("premium").id).toBe("pro");
    expect(getPlan("unknown").id).toBe("free");
    expect(getPlan(null).id).toBe("free");
  });

  it("includes honest launch FAQ copy", () => {
    expect(PRICING_FAQ.some((f) => f.a.includes("Paid plans are free while we launch. We'll tell you before any charge."))).toBe(true);
  });
});

it("maps versioned dating references and keeps public launch access price-free", () => {
  expect(planReference("premium", 1)).toEqual({ version: 1, id: "pro", name: "Pro" });
  expect(planReference("premium", 2).id).toBe("free");
  expect(planReference("unknown").id).toBe("free");
  expect(planLimit({ plan: "mdp_dating_plus_monthly" }, "dailyLikes", { enforced: true })).toBe(50);
  expect(planLimit({ plan: "mdp_dating_premium_monthly" }, "seeWhoLikedYou", { enforced: true })).toBe(true);
  expect(planLimit({ plan: "unknown" }, "dailyLikes", { enforced: false })).toBeNull();
  const data = launchCatalogue();
  expect(data.billing).toBe(false);
  expect(data.plans.map(p => p.id)).toEqual(PLANS.map(p => p.id));
  expect(JSON.stringify(data)).not.toMatch(/cents|price|€/i);
  for (const plan of data.plans) expect(Object.values(plan.limits).every(v => v === null || v === true)).toBe(true);
});
