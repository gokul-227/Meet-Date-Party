import { clientLimit } from "@/lib/client-limit";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { HttpError } from "@/lib/security";
import {
  appOrigin,
  authorizationUrl,
  encodeFlow,
  flowCookieName,
  FLOW_TTL_SECONDS,
  isProvider,
  newFlow,
  providerCredentials,
} from "@/lib/oauth";
import { leaveSite } from "@/lib/leave-site";
import { callbackOrigin, workosActive } from "@/lib/workos";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  req: Request,
  ctx: { params: Promise<{ provider: string }> },
) {
  if (req.headers.get("origin") !== callbackOrigin(req)) return new NextResponse(null, { status: 403 });
  const { provider } = await ctx.params;
  const origin = appOrigin(req.url);
  if (!isProvider(provider))
    return new NextResponse("Not found", { status: 404 });
  // AUTH_PROVIDER=workos: the same buttons go through WorkOS AuthKit; the direct flow below is the rollback path.
  if (workosActive()) {
    const u = new URL("/api/auth/workos/start", req.url);
    u.searchParams.set("provider", provider);
    const next = new URL(req.url).searchParams.get("next");
    if (next) u.searchParams.set("next", next);
    return NextResponse.redirect(callbackOrigin(req) + u.pathname + u.search, 307);
  }
  const creds = providerCredentials(provider);
  if (!creds)
    return NextResponse.redirect(
      `${origin}/login?error=oauth_unavailable`,
      303,
    );
  try {
    await clientLimit(req, "oauth-start", 600, 900);
  } catch (e) {
    if (e instanceof HttpError && e.status === 429)
      return NextResponse.redirect(
        `${origin}/login?error=oauth_rate_limited`,
        303,
      );
    throw e;
  }
  const flow = newFlow(new URL(req.url).searchParams.get("next"));
  (await cookies()).set(flowCookieName(provider), encodeFlow(flow), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    // Lax: the provider returns via a top-level GET navigation, which carries Lax cookies.
    sameSite: "lax",
    path: "/api/auth/oauth",
    maxAge: FLOW_TTL_SECONDS,
  });
  return leaveSite(authorizationUrl(provider, creds.id, origin, flow));
}
