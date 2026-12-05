// Slack request signatures and signed confirmation tokens (mirrors RAP app/domains/slack/security.py).
//
// Slack signs every request: v0=HMAC-SHA256(signing secret, "v0:{timestamp}:{raw body}"). Requests more than five
// minutes off are refused (replays). While SLACK_SIGNING_SECRET is unset every request is refused.
//
// Confirm buttons for destructive or monetary commands carry a token signed with the same secret: the command
// text, the Slack user who asked and an expiry. Only that user can confirm it, and only before it expires.
import { createHmac, timingSafeEqual } from "node:crypto";

export const MAX_AGE_SECONDS = 300;

const secret = () => process.env.SLACK_SIGNING_SECRET ?? "";
const confirmMinutes = () => {
  const v = Number(process.env.SLACK_CONFIRM_MINUTES);
  return Number.isFinite(v) && v > 0 ? v : 10;
};

function safeEqual(a: string, b: string) {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export function sign(base: string, key = secret()) {
  return "v0=" + createHmac("sha256", key).update(base).digest("hex");
}

export function verify(body: string, timestamp: string | null, signature: string | null, now = Date.now() / 1000) {
  const key = secret();
  if (!key || !timestamp || !signature) return false;
  const ts = Number(timestamp);
  if (!Number.isInteger(ts) || Math.abs(now - ts) > MAX_AGE_SECONDS) return false;
  return safeEqual(sign(`v0:${timestamp}:${body}`, key), signature);
}

const mac = (data: string) => createHmac("sha256", "mdp-confirm:" + secret()).update(data).digest("hex").slice(0, 32);

export function confirmToken(slackUserId: string, text: string, now = Date.now() / 1000) {
  const data = JSON.stringify({ u: slackUserId, t: text, e: Math.floor(now + confirmMinutes() * 60) });
  return Buffer.from(data).toString("base64url") + "." + mac(data);
}

/** The confirmed command text, or null when forged, expired or someone else's. */
export function readConfirmToken(token: string, slackUserId: string, now = Date.now() / 1000): string | null {
  if (!secret()) return null;
  const dot = token.lastIndexOf(".");
  if (dot < 0) return null;
  const data = Buffer.from(token.slice(0, dot), "base64url").toString();
  if (!safeEqual(mac(data), token.slice(dot + 1))) return null;
  try {
    const b = JSON.parse(data) as { u?: unknown; t?: unknown; e?: unknown };
    if (b.u !== slackUserId || typeof b.t !== "string" || Number(b.e) < now) return null;
    return b.t;
  } catch {
    return null;
  }
}
