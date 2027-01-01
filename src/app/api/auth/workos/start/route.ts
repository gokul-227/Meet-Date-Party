import { clientLimit } from "@/lib/client-limit";
// Starts "Continue with Google / Microsoft" through WorkOS AuthKit (AUTH_PROVIDER=workos).
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { HttpError } from "@/lib/security";
import { leaveSite } from "@/lib/leave-site";
import { safeNext } from "@/lib/oauth";
import {
  authorizationUrl,
  CALLBACK_PATH,
  callbackOrigin,
  encodeState,
  isWorkOSProvider,
  newState,
  STATE_COOKIE,
  STATE_TTL_SECONDS,
  workosActive,
} from "@/lib/workos";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (req.headers.get("origin") !== callbackOrigin(req)) return new NextResponse(null, { status: 403 });
  const origin = callbackOrigin(req);
  const params = new URL(req.url).searchParams;
  const provider = params.get("provider") ?? "";
  if (!isWorkOSProvider(provider)) return new NextResponse("Not found", { status: 404 });
  if (!workosActive()) return NextResponse.redirect(`${origin}/login?error=oauth_unavailable`, 303);
  try {
    await clientLimit(req, "workos-start", 600, 900);
  } catch (e) {
    if (e instanceof HttpError && e.status === 429)
      return NextResponse.redirect(`${origin}/login?error=oauth_rate_limited`, 303);
    throw e;
  }
  const s = newState(safeNext(params.get("next")));
  (await cookies()).set(STATE_COOKIE, encodeState(s), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    // Lax: WorkOS returns through a top-level GET navigation.
    sameSite: "lax",
    path: "/api/auth/workos",
    maxAge: STATE_TTL_SECONDS,
  });
  return leaveSite(authorizationUrl(provider, origin + CALLBACK_PATH, s.state));
}
