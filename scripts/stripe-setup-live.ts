// Idempotent Stripe setup for Meet-Date-Party live payments (shared Stripe account).
//
//   STRIPE_SECRET_KEY=... npx tsx scripts/stripe-setup-live.ts <secret-out-path> \
//     --plus-cents=<amount> --premium-cents=<amount> [--currency=eur] [--recreate-webhook]
//
// - Finds prices by lookup_key, creating the product and the monthly price (metadata app=meet-date-party) when missing.
// - Finds the webhook endpoint by URL, creating it for only the needed event types, or updating its event list.
// - Prints ONLY non-secret IDs. The webhook signing secret is written to <secret-out-path> (mode 600), never stdout.
//   Stripe only reveals the secret when an endpoint is created; pass --recreate-webhook to rotate an existing one.
// The key is read from the environment and is never printed or logged.
import { writeFileSync, chmodSync } from "node:fs";
import Stripe from "stripe";
import {
  APP_TAG,
  BILLING_EVENT_TYPES,
  PLAN_LOOKUP_KEYS,
  type PaidPlan,
} from "../modules/dating/src/server/billing";

const WEBHOOK_PATH = "/api/dating/v1/webhooks/billing";
const WEBHOOK_URL = `https://meet-date-party.com${WEBHOOK_PATH}`;

function arg(name: string) {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
  return hit?.slice(name.length + 3);
}

async function main() {
  const key = process.env.STRIPE_SECRET_KEY || "";
  const secretPath = process.argv.slice(2).find((a) => !a.startsWith("--"));
  const currency = (arg("currency") || "eur").toLowerCase();
  const amounts: Record<PaidPlan, number> = {
    plus: Number(arg("plus-cents")),
    premium: Number(arg("premium-cents")),
  };
  if (!/^(sk|rk)_live_/.test(key)) throw new Error("STRIPE_SECRET_KEY must be a live key (sk_live_ or rk_live_).");
  if (!secretPath) throw new Error("Usage: stripe-setup-live.ts <webhook-secret-out-path> --plus-cents=N --premium-cents=N");
  for (const plan of ["plus", "premium"] as const)
    if (!Number.isInteger(amounts[plan]) || amounts[plan] < 50)
      throw new Error(`--${plan}-cents must be an integer amount in the smallest currency unit (>= 50).`);

  const stripe = new Stripe(key);
  const metadata = { app: APP_TAG };
  const priceIds: Record<PaidPlan, string> = { plus: "", premium: "" };

  for (const plan of ["plus", "premium"] as const) {
    const lookup_key = PLAN_LOOKUP_KEYS[plan];
    const found = (await stripe.prices.list({ lookup_keys: [lookup_key], active: true, limit: 1 })).data[0];
    if (found) {
      if (found.unit_amount !== amounts[plan] || found.currency !== currency)
        console.warn(
          `WARNING: existing ${plan} price ${found.id} is ${found.unit_amount} ${found.currency}, not ${amounts[plan]} ${currency}. ` +
            "Prices are immutable; archive it in the Dashboard and rerun to create a new one.",
        );
      priceIds[plan] = found.id;
      continue;
    }
    const product = await stripe.products.create({
      name: plan === "plus" ? "Meet-Date-Party Plus" : "Meet-Date-Party Premium",
      metadata: { ...metadata, plan },
    });
    const price = await stripe.prices.create({
      product: product.id,
      currency,
      unit_amount: amounts[plan],
      recurring: { interval: "month" },
      lookup_key,
      metadata: { ...metadata, plan },
    });
    priceIds[plan] = price.id;
  }

  const enabled_events = [...BILLING_EVENT_TYPES] as Stripe.WebhookEndpointCreateParams.EnabledEvent[];
  let endpoint: Stripe.WebhookEndpoint | undefined;
  for await (const e of stripe.webhookEndpoints.list({ limit: 100 }))
    if (e.url === WEBHOOK_URL) {
      endpoint = e;
      break;
    }
  let secretWritten = false;
  if (endpoint && process.argv.includes("--recreate-webhook")) {
    await stripe.webhookEndpoints.del(endpoint.id);
    endpoint = undefined;
  }
  if (endpoint) {
    endpoint = await stripe.webhookEndpoints.update(endpoint.id, { enabled_events, metadata, disabled: false });
  } else {
    endpoint = await stripe.webhookEndpoints.create({
      url: WEBHOOK_URL,
      enabled_events,
      metadata,
      description: "Meet-Date-Party dating Plus/Premium billing",
    });
    writeFileSync(secretPath, `${endpoint.secret}\n`, { mode: 0o600 });
    chmodSync(secretPath, 0o600);
    secretWritten = true;
  }

  console.log(`STRIPE_PLUS_PRICE=${priceIds.plus}`);
  console.log(`STRIPE_PREMIUM_PRICE=${priceIds.premium}`);
  console.log(`webhook endpoint id: ${endpoint.id} (${WEBHOOK_URL})`);
  console.log(`webhook events: ${enabled_events.join(", ")}`);
  console.log(
    secretWritten
      ? `STRIPE_WEBHOOK_SECRET written to ${secretPath} (mode 600).`
      : "Webhook endpoint already existed; its secret is unchanged and was NOT written. Use --recreate-webhook to rotate.",
  );
}

main().catch((e: unknown) => {
  // Print only the message: Stripe error objects can carry request headers.
  console.error(e instanceof Error ? e.message : "Stripe setup failed.");
  process.exit(1);
});
