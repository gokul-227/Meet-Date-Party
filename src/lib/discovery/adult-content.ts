// 18+ (explicit) creator posts (owner rule, 2026-12-04):
//   1. Explicit posts are ALLOWED, but they can NEVER be monetized: no pay-per-view price, no membership tier,
//      subscribers-only visibility IS allowed (owner decision 2026-12-04), no tips attached to them. The server rejects every such combination.
//   2. Explicit content is age-gated: body and media are returned only to a signed-in viewer (every account is
//      18+ by registration) who opted in for this request (?adult=1). Author and admins always see their posts.
//   3. Creators with ANY 18+ post cannot receive tips (owner decision 2026-12-06, SEC-004).
// Storage: the Post.explicit boolean column (migration 20261216090000_post_explicit_flag, backfilled from the
// legacy prefix) is the source of truth. For compatibility the server-controlled "[18+]" preview prefix is still
// written, and a post counts as explicit when EITHER is set. Clients never write the prefix themselves:
// markPreview() strips any user-typed marker and re-applies it from the explicit boolean.
import { HttpError } from "@/lib/security";

export const EXPLICIT_MARK = "[18+]";

export function isExplicit(post: { preview: string; explicit?: boolean | null } | null | undefined) {
  return !!post && (post.explicit === true || post.preview.trimStart().startsWith(EXPLICIT_MARK));
}

/** Prisma `where` fragment matching explicit posts (column, or legacy prefix for rows written before it). */
export function explicitPostWhere() {
  return { OR: [{ explicit: true }, { preview: { startsWith: EXPLICIT_MARK } }] };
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
