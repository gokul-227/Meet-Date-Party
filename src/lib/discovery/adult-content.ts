// 18+ (explicit) creator posts (owner rule, 2026-12-04):
//   1. Explicit posts are ALLOWED, but they can NEVER be monetized: no pay-per-view price, no membership tier,
//      no subscribers-only visibility, and no tips attached to them. The server rejects every such combination.
//   2. Explicit content is age-gated: body and media are returned only to a signed-in viewer (every account is
//      18+ by registration) who opted in for this request (?adult=1). Author and admins always see their posts.
// The Post table has no `explicit` column yet (requested in docs/program/schema-requests.md), so the flag is
// stored as a server-controlled prefix on the public preview. Clients never write the prefix themselves:
// markPreview() strips any user-typed marker and re-applies it from the explicit boolean.
import { HttpError } from "@/lib/security";

export const EXPLICIT_MARK = "[18+]";

export function isExplicit(post: { preview: string } | null | undefined) {
  return !!post && post.preview.trimStart().startsWith(EXPLICIT_MARK);
}

/** Remove every leading marker the user may have typed, then apply it again only when explicit. */
export function markPreview(preview: string, explicit: boolean) {
  let clean = preview.trimStart();
  while (clean.startsWith(EXPLICIT_MARK)) clean = clean.slice(EXPLICIT_MARK.length).trimStart();
  return explicit ? `${EXPLICIT_MARK} ${clean}` : clean;
}

/** Display preview without the internal marker. */
export function displayPreview(preview: string) {
  return markPreview(preview, false);
}

type Monetization = { ppvPriceCents?: number | null; tierId?: string | null; visibility?: string | null; tip?: boolean };

/** Throws 400 when an explicit post would be monetized in any way. */
export function assertNotMonetizable(explicit: boolean, m: Monetization) {
  if (!explicit) return;
  if (m.ppvPriceCents && m.ppvPriceCents > 0) throw new HttpError(400, "18+ posts cannot have a pay-per-view price.");
  if (m.tierId) throw new HttpError(400, "18+ posts cannot be gated behind a membership tier.");
  if (m.visibility && m.visibility !== "PUBLIC") throw new HttpError(400, "18+ posts cannot be subscribers-only. They are free for signed-in adults who opt in.");
  if (m.tip) throw new HttpError(400, "18+ posts cannot receive tips.");
}

/** True when the viewer may see the body/media of an explicit post. */
export function explicitVisible(
  post: { authorId: string },
  user: { id: string; role: string } | null,
  optedIn: boolean,
) {
  if (!user) return false;
  if (user.id === post.authorId || user.role === "ADMIN") return true;
  return optedIn;
}

export const adultOptIn = (url: URL) => url.searchParams.get("adult") === "1";
