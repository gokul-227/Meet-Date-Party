import { paymentMode, stripeTestKey } from "./launch";
import Stripe from "stripe";
export type PaidPlan = "plus" | "premium";
export type BillingMode = "live" | "sandbox";
/**
 * The Stripe account is shared with another product. Every Stripe object this
 * app creates carries metadata.app=APP_TAG, and the webhook ignores (200, no
 * side effects) every event whose object is not tagged with it.
 */
export const APP_TAG = "meet-date-party";
/** Event types the webhook acts on; the setup script subscribes to exactly these. */
export const BILLING_EVENT_TYPES = [
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
] as const;
export const PLAN_LOOKUP_KEYS: Record<PaidPlan, string> = {
  plus: "mdp_dating_plus_monthly",
  premium: "mdp_dating_premium_monthly",
};
export interface CheckoutCustomer {
  id: string;
  email: string;
}
export interface BillingProvider {
  readonly name: "stripe-sandbox" | "stripe-live";
  checkout(
    customer: CheckoutCustomer,
    plan: PaidPlan,
    origin: string,
  ): Promise<{ url: string | null }>;
  verifyEvent(raw: Buffer, signature: string): Stripe.Event;
  subscription(providerId: string): Promise<Stripe.Subscription>;
  /** Cancels a subscription at once (account purge). The Stripe customer is kept. */
  cancelSubscription(providerId: string): Promise<void>;
}
export class BillingUnavailableError extends Error {
  statusCode = 503;
  constructor() {
    super("Billing is not configured");
  }
}
/**
 * Which Stripe mode events and keys must match. The adapter rejects live mode, and with PAYMENT_MODE unset
 * (paymentMode() "disabled") there is no test key either, so no provider can be built.
 */
export function billingMode(env: Record<string, string | undefined> = process.env): BillingMode {
  return paymentMode(env) === "live" ? "live" : "sandbox";
}
/** The key must match the mode, so a test key can never run live or vice versa. */
export function keyMatchesMode(key: string, mode: BillingMode) {
  return mode === "live"
    ? /^(sk|rk)_live_/.test(key)
    : /^(sk|rk)_test_/.test(key);
}
/** True only when the event's object is tagged metadata.app=meet-date-party. */
export function isAppEvent(event: Pick<Stripe.Event, "data">) {
  const object = event?.data?.object as
    | { metadata?: Record<string, string> | null }
    | undefined;
  return object?.metadata?.app === APP_TAG;
}
/** Success/cancel URLs come from APP_URL (falls back to the dating origin). */
export function checkoutUrls(
  origin: string,
  env: Record<string, string | undefined> = process.env,
) {
  const base = (env.APP_URL || origin).replace(/\/+$/, "");
  const prefix = env.UNIFIED_DATABASE_URL ? "/dating" : "";
  return {
    success_url: `${base}${prefix}/checkout?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${base}${prefix}/plans`,
  };
}
/** Mode is enforced in the adapter, not just in its callers. */
export class StripeBillingProvider implements BillingProvider {
  readonly name: "stripe-sandbox" | "stripe-live";
  private stripe: Stripe;
  constructor(
    key: string,
    private webhookSecret: string | undefined,
    private prices: Record<PaidPlan, string | undefined>,
    readonly mode: BillingMode = "sandbox",
  ) {
    if (process.env.NODE_ENV === "production" || mode !== "sandbox" || !keyMatchesMode(key, mode)) throw new BillingUnavailableError();
    this.name = "stripe-sandbox";
    this.stripe = new Stripe(key);
  }
  async checkout(customer: CheckoutCustomer, plan: PaidPlan, origin: string) {
    const price = this.prices[plan];
    if (!price) throw new BillingUnavailableError();
    const metadata = { app: APP_TAG, userId: customer.id, plan };
    const session = await this.stripe.checkout.sessions.create({
      mode: "subscription",
      line_items: [{ price, quantity: 1 }],
      client_reference_id: customer.id,
      metadata,
      subscription_data: { metadata },
      ...checkoutUrls(origin),
      customer_email: customer.email,
    });
    return { url: session.url };
  }
  verifyEvent(raw: Buffer, signature: string) {
    if (!this.webhookSecret) throw new BillingUnavailableError();
    return this.stripe.webhooks.constructEvent(
      raw,
      signature,
      this.webhookSecret,
    );
  }
  subscription(providerId: string) {
    return this.stripe.subscriptions.retrieve(providerId);
  }
  async cancelSubscription(providerId: string) {
    try {
      await this.stripe.subscriptions.cancel(providerId);
    } catch (e) {
      // Already cancelled or gone at Stripe: nothing left to stop.
      if ((e as { code?: string }).code === "resource_missing") return;
      throw e;
    }
  }
}
/** @deprecated kept for existing imports; use StripeBillingProvider. */
export const StripeSandboxProvider = StripeBillingProvider;
export function billingProvider(): BillingProvider {
  return new StripeBillingProvider(
    stripeTestKey() || "",
    process.env.STRIPE_WEBHOOK_SECRET,
    {
      plus: process.env.STRIPE_PLUS_PRICE,
      premium: process.env.STRIPE_PREMIUM_PRICE,
    },
    billingMode(),
  );
}
