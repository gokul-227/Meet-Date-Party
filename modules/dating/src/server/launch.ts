export type PaymentMode = "sandbox" | "live" | "disabled";
/**
 * PAYMENT_MODE, read in one place. Default: "disabled". Only the exact values "sandbox" and "live" are
 * recognised; unset, empty, misspelled or differently cased values mean payments are off.
 * "live" is recognised only so it can be refused: no payment path runs live yet.
 * Sandbox payments also stay off in production (NODE_ENV=production), see sandboxAllowed().
 */
export function paymentMode(env: Record<string, string | undefined> = process.env): PaymentMode {
  const mode = env.PAYMENT_MODE;
  return mode === "sandbox" || mode === "live" ? mode : "disabled";
}
export function sandboxAllowed() {
  return process.env.NODE_ENV !== "production" && paymentMode() === "sandbox";
}
export function stripeTestKey() {
  const key = process.env.STRIPE_SECRET_KEY;
  return sandboxAllowed() && key && /^(sk|rk)_test_.+/.test(key) ? key : undefined;
}
