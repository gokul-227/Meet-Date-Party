// Trust & safety helpers (phase 16). Other modules may call screenText()/screen() before storing user text and
// the rate-limit helpers before abuse-prone actions. Blocked terms are configured in PlatformSetting
// `moderation.blockedTerms` (a JSON array of strings, edited at /admin/config).
import { db } from "@/lib/db";
import { HttpError, rateLimit } from "@/lib/security";
import { DEFAULT_BLOCKED_TERMS, parseTerms, screenText } from "@/lib/text-screen";

// The matching itself is pure and shared with the dating service (src/lib/text-screen.ts).
export { DEFAULT_BLOCKED_TERMS, parseTerms, screenText };

export async function blockedTerms() {
  const s = await db.platformSetting.findUnique({ where: { key: "moderation.blockedTerms" } });
  return s ? parseTerms(s.value) : DEFAULT_BLOCKED_TERMS;
}

export async function screen(text: string) {
  return screenText(text, await blockedTerms());
}

let termsCache: { at: number; terms: string[] } | null = null;
/** blockedTerms() cached for a minute: it is read on every screened write. */
export async function blockedTermsCached() {
  if (termsCache && Date.now() - termsCache.at < 60_000) return termsCache.terms;
  termsCache = { at: Date.now(), terms: await blockedTerms() };
  return termsCache.terms;
}

/**
 * Refuses member text that contains a term from the admin-configured block list (Admin > Config). Used for text
 * other people see in listings and notifications: event, outing and community names and descriptions, posts and
 * comments. With no terms configured (the default) nothing is refused.
 */
export async function assertAllowedText(...texts: (string | null | undefined)[]) {
  const terms = await blockedTermsCached();
  if (!terms.length) return;
  if (!screenText(texts.filter(Boolean).join("\n"), terms).ok)
    throw new HttpError(400, "This text contains words that are not allowed here. Please rephrase it.");
}

// Rate-limit presets (wrap security.rateLimit, which throws HttpError 429).
export const RATE_LIMITS = {
  report: { max: 20, windowSeconds: 3600 },
  message: { max: 60, windowSeconds: 60 },
  post: { max: 30, windowSeconds: 3600 },
  submission: { max: 10, windowSeconds: 3600 },
  payment: { max: 20, windowSeconds: 600 },
} as const;
export type RateLimitKind = keyof typeof RATE_LIMITS;

export function limitFor(kind: RateLimitKind, userId: string) {
  const { max, windowSeconds } = RATE_LIMITS[kind];
  return rateLimit(`${kind}:${userId}`, max, windowSeconds);
}
