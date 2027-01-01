import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import Stripe from "stripe";
import {
  APP_TAG,
  BILLING_EVENT_TYPES,
  BillingUnavailableError,
  StripeBillingProvider,
  billingMode,
  checkoutUrls,
  isAppEvent,
  keyMatchesMode,
} from "../modules/dating/src/server/billing";
import { paymentMode, sandboxAllowed, stripeTestKey } from "../modules/dating/src/server/launch";
import { paymentProvider } from "@/lib/payments";
import { assertNotMonetizable, markPreview, isExplicit } from "@/lib/discovery/adult-content";

const secret = "whsec_unit_test";
const prices = { plus: "price_plus", premium: "price_premium" };
const signed = (provider: StripeBillingProvider, event: object) => {
  const payload = JSON.stringify(event);
  const header = new Stripe("sk_test_x").webhooks.generateTestHeaderString({ payload, secret });
  return provider.verifyEvent(Buffer.from(payload), header);
};

describe("shared Stripe account: webhook app filtering", () => {
  const provider = new StripeBillingProvider("sk_test_unit", secret, prices, "sandbox");
  it("accepts events whose object is tagged app=meet-date-party", () => {
    const e = signed(provider, { id: "evt_1", type: "customer.subscription.updated", livemode: false, data: { object: { id: "sub_1", metadata: { app: APP_TAG } } } });
    expect(isAppEvent(e)).toBe(true);
  });
  it("ignores events from the other product, untagged objects and malformed data", () => {
    const foreign = signed(provider, { id: "evt_2", type: "customer.subscription.updated", livemode: false, data: { object: { id: "sub_2", metadata: { app: "remote-ai-platform" } } } });
    expect(isAppEvent(foreign)).toBe(false);
    expect(isAppEvent({ data: { object: { metadata: {} } } } as never)).toBe(false);
    expect(isAppEvent({ data: { object: {} } } as never)).toBe(false);
    expect(isAppEvent({ data: {} } as never)).toBe(false);
    expect(isAppEvent({ data: { object: { metadata: null } } } as never)).toBe(false);
  });
  it("verifies the signature over the raw body", () => {
    const payload = JSON.stringify({ id: "evt_3", type: "x", data: { object: {} } });
    const header = new Stripe("sk_test_x").webhooks.generateTestHeaderString({ payload, secret });
    expect(() => provider.verifyEvent(Buffer.from(payload + " "), header)).toThrow();
    expect(() => provider.verifyEvent(Buffer.from(payload), "t=1,v1=bad")).toThrow();
  });
  it("subscribes only to subscription lifecycle events", () => {
    expect([...BILLING_EVENT_TYPES]).toEqual(["customer.subscription.created", "customer.subscription.updated", "customer.subscription.deleted"]);
  });
  it("the webhook handler returns before idempotency or side effects for foreign events", () => {
    const src = readFileSync("modules/dating/src/server/app.ts", "utf8");
    const filter = src.indexOf("if (!isAppEvent(event!)) return { received: true, ignored: true }");
    expect(filter).toBeGreaterThan(0);
    expect(filter).toBeLessThan(src.indexOf("INSERT INTO billing_events"));
    expect(src).toContain("sub.metadata?.app !== APP_TAG");
  });
});

describe("PAYMENT_MODE live vs sandbox", () => {
  it("only PAYMENT_MODE=live is live", () => {
    expect(billingMode({ PAYMENT_MODE: "live" })).toBe("live");
    expect(billingMode({ PAYMENT_MODE: "sandbox" })).toBe("sandbox");
    expect(billingMode({})).toBe("sandbox");
  });
  it("F057: PAYMENT_MODE defaults to disabled and only exact values are recognised", () => {
    expect(paymentMode({})).toBe("disabled");
    expect(paymentMode({ PAYMENT_MODE: "" })).toBe("disabled");
    expect(paymentMode({ PAYMENT_MODE: "Sandbox" })).toBe("disabled");
    expect(paymentMode({ PAYMENT_MODE: " sandbox" })).toBe("disabled");
    expect(paymentMode({ PAYMENT_MODE: "test" })).toBe("disabled");
    expect(paymentMode({ PAYMENT_MODE: "sandbox" })).toBe("sandbox");
    expect(paymentMode({ PAYMENT_MODE: "live" })).toBe("live");
  });
  it("F057: payments stay off when PAYMENT_MODE is unset, and sandbox stays off in production", () => {
    const env = process.env as Record<string, string | undefined>;
    const saved = { mode: env.PAYMENT_MODE, node: env.NODE_ENV, key: env.STRIPE_SECRET_KEY };
    try {
      env.STRIPE_SECRET_KEY = "sk_test_x";
      delete env.PAYMENT_MODE;
      env.NODE_ENV = "test";
      expect(sandboxAllowed()).toBe(false);
      expect(stripeTestKey()).toBeUndefined();
      expect(() => paymentProvider()).toThrow(/not enabled/);
      env.PAYMENT_MODE = "sandbox";
      expect(sandboxAllowed()).toBe(true);
      env.NODE_ENV = "production";
      expect(sandboxAllowed()).toBe(false);
      expect(stripeTestKey()).toBeUndefined();
    } finally {
      for (const [k, v] of [["PAYMENT_MODE", saved.mode], ["NODE_ENV", saved.node], ["STRIPE_SECRET_KEY", saved.key]] as const) {
        if (v === undefined) delete env[k];
        else env[k] = v;
      }
    }
  });
  it("refuses a key that does not match the mode", () => {
    expect(keyMatchesMode("sk_live_a", "live")).toBe(true);
    expect(keyMatchesMode("rk_live_a", "live")).toBe(true);
    expect(keyMatchesMode("sk_test_a", "live")).toBe(false);
    expect(keyMatchesMode("sk_live_a", "sandbox")).toBe(false);
    expect(() => new StripeBillingProvider("sk_test_a", secret, prices, "live")).toThrow(BillingUnavailableError);
    expect(() => new StripeBillingProvider("", secret, prices, "sandbox")).toThrow(BillingUnavailableError);
  });
  it("tags checkout session and subscription with app metadata and uses APP_URL", async () => {
    const provider = new StripeBillingProvider("sk_test_unit", secret, prices, "sandbox");
    let params: Stripe.Checkout.SessionCreateParams | undefined;
    (provider as unknown as { stripe: { checkout: { sessions: { create: (p: Stripe.Checkout.SessionCreateParams) => Promise<{ url: string }> } } } }).stripe = {
      checkout: { sessions: { create: async (p) => ((params = p), { url: "https://checkout.stripe.com/x" }) } },
    };
    const prev = { ...process.env };
    process.env.APP_URL = "https://meet-date-party.com/";
    process.env.UNIFIED_DATABASE_URL = "postgres://unified";
    try {
      await provider.checkout({ id: "u1", email: "a@example.com" }, "plus", "http://ignored");
    } finally {
      process.env = prev;
    }
    expect(provider.name).toBe("stripe-sandbox");
    expect(params?.metadata).toMatchObject({ app: APP_TAG, userId: "u1", plan: "plus" });
    expect(params?.subscription_data?.metadata).toMatchObject({ app: APP_TAG, plan: "plus" });
    expect(params?.line_items).toEqual([{ price: "price_plus", quantity: 1 }]);
    expect(params?.success_url).toBe("https://meet-date-party.com/dating/checkout?session_id={CHECKOUT_SESSION_ID}");
    expect(params?.cancel_url).toBe("https://meet-date-party.com/dating/plans");
  });
  it("falls back to the dating origin when APP_URL is unset", () => {
    expect(checkoutUrls("http://127.0.0.1:5179", {}).cancel_url).toBe("http://127.0.0.1:5179/plans");
  });
});

describe("18+ content is never monetized (server-side)", () => {
  const explicit = isExplicit({ preview: markPreview("hi", true) });
  it("rejects PPV, tiers and tips on explicit posts", () => {
    expect(explicit).toBe(true);
    expect(() => assertNotMonetizable(explicit, { ppvPriceCents: 100 })).toThrow(/pay-per-view/);
    expect(() => assertNotMonetizable(explicit, { tierId: "t" })).toThrow(/tier/);
    expect(() => assertNotMonetizable(explicit, { tip: true })).toThrow(/tips/);
  });
  it("users cannot spoof or strip the explicit marker", () => {
    expect(isExplicit({ preview: markPreview("[18+] [18+] x", false) })).toBe(false);
    expect(isExplicit({ preview: markPreview("x", true) })).toBe(true);
  });
  it("creator handlers enforce the block on post creation, PPV pricing and PPV purchase", () => {
    const src = readFileSync("src/lib/discovery/handlers/creator.ts", "utf8");
    expect(src).toContain("assertNotMonetizable(isExplicit(post), { tierId: data.tierId })");
    expect(src).toContain("assertNotMonetizable(isExplicit(post), { ppvPriceCents: priceCents })");
    expect(src).toContain("assertNotMonetizable(isExplicit(post), { ppvPriceCents: post.ppvPriceCents })");
  });
});
