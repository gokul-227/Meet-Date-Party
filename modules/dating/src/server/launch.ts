export function sandboxAllowed() {
  return process.env.NODE_ENV !== "production" && process.env.PAYMENT_MODE === "sandbox";
}
export function stripeTestKey() {
  const key = process.env.STRIPE_SECRET_KEY;
  return sandboxAllowed() && key && /^(sk|rk)_test_.+/.test(key) ? key : undefined;
}
