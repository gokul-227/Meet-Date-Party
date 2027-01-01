import { clientLimit } from "@/lib/client-limit";
// WorkOS AuthKit OAuth callback: exchange the code, link the WorkOS user to MDP's User by verified email,
// then issue MDP's own session cookie. New accounts finish at /complete-profile (username, 18+, terms).
import { recordOnce } from "@/lib/analytics/server";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { db } from "@/lib/db";
import { audit, createSession, HttpError } from "@/lib/security";
import { OAuthError } from "@/lib/oauth";
import { callbackOrigin, checkState, exchangeCode, STATE_COOKIE, workosActive, WorkOSError } from "@/lib/workos";
import { linkWorkOSUser } from "@/lib/workos-link";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const origin = callbackOrigin(req);
  const fail = (code: string) => NextResponse.redirect(`${origin}/login?error=oauth_${code}`, 303);
  const jar = await cookies();
  const cookie = jar.get(STATE_COOKIE)?.value;
  // One-shot: the state cookie is consumed whatever the outcome.
  jar.delete({ name: STATE_COOKIE, path: "/api/auth/workos" });
  const params = new URL(req.url).searchParams;
  if (params.get("error")) return fail("cancelled");
  if (!workosActive()) return fail("unavailable");
  try {
    await clientLimit(req, "workos-callback", 600, 900);
    const s = checkState(cookie, params.get("state"));
    const code = params.get("code");
    if (!code || code.length > 512 || !/^[A-Za-z0-9_\-]+$/.test(code)) throw new WorkOSError(400, "code_missing");
    const wu = await exchangeCode(code);
    const result = await linkWorkOSUser(db, wu);
    const user = result.user;
    if (user.suspended) {
      await audit(user.id, "account.workos_suspended", user.id, "oauth");
      return fail("suspended");
    }
    await createSession(user.id);
    if (user.emailVerifiedAt) await recordOnce("email_verified", user.id, { props: { method: "oauth" }, req });
    await audit(user.id, result.created ? "account.workos_register" : "account.workos_login", user.id, "oauth");
    if (!user.ageConfirmedAt)
      return NextResponse.redirect(`${origin}/complete-profile?next=${encodeURIComponent(s.next)}`, 303);
    return NextResponse.redirect(origin + s.next, 303);
  } catch (e) {
    if (e instanceof OAuthError) {
      await audit(null, "account.workos_failed", "oauth", e.code).catch(() => {});
      return fail(e.code);
    }
    if (e instanceof WorkOSError) {
      await audit(null, "account.workos_failed", "oauth", e.code || String(e.status)).catch(() => {});
      return fail(e.status >= 500 ? "failed" : e.code.startsWith("state") ? e.code : "cancelled");
    }
    if (e instanceof HttpError && e.status === 429) return fail("rate_limited");
    console.error("WorkOS callback failed", (e as Error).message);
    return fail("failed");
  }
}
