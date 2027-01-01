// Word filter for first messages: a member's opening message in a chat is checked against the blocked terms.
// On a hit the sender is warned first (422) and can edit it; if they send it anyway, it is held for staff review
// (held_messages) and only delivered when a moderator releases it. Later messages are not filtered.
import { screenText } from "../../../../src/lib/text-screen.ts";
import { sharedBlockedTerms } from "./unified.ts";

/**
 * Always checked in first messages, on top of the terms staff configure in Admin > Config (moderation.blockedTerms):
 * phrases typical of money scams and paid sexual services in an opening message.
 */
export const FIRST_MESSAGE_TERMS = [
  "cash app", "cashapp", "venmo", "paypal me", "gift card", "western union", "wire transfer", "bitcoin",
  "crypto", "send money", "sugar daddy", "escort", "onlyfans",
] as const;

export const FIRST_MESSAGE_WARNING =
  "Please edit your first message. It contains words that are often used in scams or abuse. If you send it anyway, our safety team checks it before it is delivered.";
export const FIRST_MESSAGE_HELD = "Sent for a safety check. We deliver it if it follows our rules.";

let cache: { at: number; terms: string[] } | null = null;
async function terms() {
  if (!cache || Date.now() - cache.at > 60_000) cache = { at: Date.now(), terms: [...FIRST_MESSAGE_TERMS, ...(await sharedBlockedTerms())] };
  return cache.terms;
}

/** The blocked terms found in a first message (empty when it may be sent). */
export async function firstMessageHits(body: string) {
  return screenText(body, await terms()).hits;
}
