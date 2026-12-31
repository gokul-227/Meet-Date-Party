import { afterEach, expect, it, vi } from "vitest";
import { stripe, stripeConfigured } from "@/lib/admin/core";
import { parse, type Ctx } from "@/lib/slack-commands";
import { isPlanLimitsEnforced } from "@/lib/plans";
import { billingProvider, BillingUnavailableError } from "../modules/dating/src/server/billing";
import { sandboxAllowed, stripeTestKey } from "../modules/dating/src/server/launch";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it.each(["live", "sandbox"])("keeps production free with %s selected", async mode => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("PAYMENT_MODE", mode);
  vi.stubEnv("PLAN_LIMITS_ENFORCED", "true");
  vi.stubEnv("STRIPE_SECRET_KEY", mode === "sandbox" ? "sk_test_unit" : "sk_live_unit");
  const network = vi.fn();
  vi.stubGlobal("fetch", network);
  expect(isPlanLimitsEnforced()).toBe(false);
  expect(sandboxAllowed()).toBe(false);
  expect(stripeConfigured()).toBe(false);
  expect(billingProvider).toThrow(BillingUnavailableError);
  await expect(stripe("prices")).rejects.toMatchObject({ status: 503 });
  await expect(parse("billing plans").cmd!.handler({} as Ctx, [])).rejects.toThrow(/setup|configured/);
  expect(network).not.toHaveBeenCalled();
});

it("accepts only test credentials in a local sandbox", () => {
  vi.stubEnv("NODE_ENV", "test");
  vi.stubEnv("PAYMENT_MODE", "sandbox");
  vi.stubEnv("STRIPE_SECRET_KEY", "sk_live_unit");
  expect(stripeTestKey()).toBeUndefined();
  vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_unit");
  expect(stripeTestKey()).toBe("sk_test_unit");
});
