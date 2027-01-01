import { clientLimit } from "@/lib/client-limit";
import { NextResponse } from "next/server";
import { recordOnce } from "@/lib/analytics/server";
import { cookies } from "next/headers";
import { db } from "@/lib/db";
import { audit, createSession, HttpError } from "@/lib/security";
import {
  appOrigin,
  checkFlow,
  exchangeCode,
  flowCookieName,
  isProvider,
  linkOrCreate,
  OAuthError,
  providerCredentials,
  verifyIdToken,
} from "@/lib/oauth";
import { workosActive } from "@/lib/workos";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  ctx: { params: Promise<{ provider: string }> },
) {
  const { provider } = await ctx.params;
  const origin = appOrigin(req.url);
  if (!isProvider(provider))
    return new NextResponse("Not found", { status: 404 });
  const fail = (code: string) =>
    NextResponse.redirect(`${origin}/login?error=oauth_${code}`, 303);
  const jar = await cookies();
  const cookie = jar.get(flowCookieName(provider))?.value;
  // One-shot: the state/PKCE/nonce cookie is consumed whatever the outcome.
  jar.delete({ name: flowCookieName(provider), path: "/api/auth/oauth" });
  const params = new URL(req.url).searchParams;
  if (params.get("error")) return fail("cancelled");
  const creds = providerCredentials(provider);
  if (!creds || workosActive()) return fail("unavailable");
  try {
    await clientLimit(req, "oauth-callback", 600, 900);
    const flow = checkFlow(cookie, params.get("state"));
    const code = params.get("code");
    if (!code || code.length > 4096) throw new OAuthError("code_missing");
    const idToken = await exchangeCode(
      provider,
      creds,
      origin,
      code,
      flow.verifier,
    );
    const identity = await verifyIdToken(
      provider,
      idToken,
      creds.id,
      flow.nonce,
    );
    const result = await linkOrCreate(db, identity);
    const user = result.user;
    if (user.suspended) {
      await audit(user.id, "account.oauth_suspended", user.id, provider);
      return fail("suspended");
    }
    await createSession(user.id);
    if (user.emailVerifiedAt) await recordOnce("email_verified", user.id, { props: { method: "oauth" }, req });
    await audit(
      user.id,
      result.kind === "created"
        ? "account.oauth_register"
        : result.kind === "linked"
          ? "account.oauth_link"
          : "account.oauth_login",
      user.id,
      provider,
    );
    if (!user.ageConfirmedAt)
      return NextResponse.redirect(
        `${origin}/complete-profile?next=${encodeURIComponent(flow.next)}`,
        303,
      );
    return NextResponse.redirect(origin + flow.next, 303);
  } catch (e) {
    if (e instanceof OAuthError) {
      await audit(null, "account.oauth_failed", provider, e.code).catch(
        () => {},
      );
      return fail(e.code);
    }
    if (e instanceof HttpError && e.status === 429) return fail("rate_limited");
    console.error("OAuth callback failed", provider, (e as Error).message);
    return fail("failed");
  }
}
