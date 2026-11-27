import Stripe from "stripe";
export type PaidPlan = "plus" | "premium";
export interface CheckoutCustomer {
  id: string;
  email: string;
}
export interface BillingProvider {
  readonly name: "stripe-sandbox";
  checkout(
    customer: CheckoutCustomer,
    plan: PaidPlan,
    origin: string,
  ): Promise<{ url: string | null }>;
  verifyEvent(raw: Buffer, signature: string): Stripe.Event;
  subscription(providerId: string): Promise<Stripe.Subscription>;
}
export class BillingUnavailableError extends Error {
  statusCode = 503;
  constructor() {
    super("Sandbox billing is not configured");
  }
}
/** Sandbox is deliberately enforced in the adapter, not just in its callers. */
export class StripeSandboxProvider implements BillingProvider {
  readonly name = "stripe-sandbox" as const;
  private stripe: Stripe;
  constructor(
    key: string,
    private webhookSecret: string | undefined,
    private prices: Record<PaidPlan, string | undefined>,
  ) {
    if (!key.startsWith("sk_test_")) throw new BillingUnavailableError();
    this.stripe = new Stripe(key);
  }
  async checkout(customer: CheckoutCustomer, plan: PaidPlan, origin: string) {
    const price = this.prices[plan];
    if (!price) throw new BillingUnavailableError();
    const session = await this.stripe.checkout.sessions.create({
      mode: "subscription",
      line_items: [{ price, quantity: 1 }],
      client_reference_id: customer.id,
      subscription_data: { metadata: { userId: customer.id, plan } },
      success_url:
        origin +
        (process.env.UNIFIED_DATABASE_URL ? "/dating" : "") +
        "/checkout?session_id={CHECKOUT_SESSION_ID}",
      cancel_url:
        origin + (process.env.UNIFIED_DATABASE_URL ? "/dating" : "") + "/plans",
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
}
export function billingProvider(): BillingProvider {
  return new StripeSandboxProvider(
    process.env.STRIPE_SECRET_KEY || "",
    process.env.STRIPE_WEBHOOK_SECRET,
    {
      plus: process.env.STRIPE_PLUS_PRICE,
      premium: process.env.STRIPE_PREMIUM_PRICE,
    },
  );
}
