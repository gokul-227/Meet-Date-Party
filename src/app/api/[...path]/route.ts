import * as slack from "@/lib/slack";
import { withAnalyticsRequest } from "@/lib/analytics/server";
import { launchCatalogue } from "@/lib/plans";
import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import { HttpError, viewer, requireUser, checkOrigin, rateLimit } from "@/lib/security";
import { clientIp, mutationBuckets } from "@/lib/login-code";
import { logServerError } from "@/lib/ops-log";
import { discoveryDispatch } from "@/lib/discovery/dispatch";
import { ANONYMOUS_MUTATIONS } from "@/lib/auth-gate/server";
import { getRoutes } from "@/lib/api/reads";
import { signInRoutes } from "@/lib/api/sign-in";
import { accountRoutes } from "@/lib/api/account";
import { postRoutes } from "@/lib/api/posts";
import { subscriptionRoutes } from "@/lib/api/subscriptions";
import { messageRoutes } from "@/lib/api/messages";
import { staffActionRoutes } from "@/lib/api/staff-actions";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
/**
 * SEC-001/SEC-011: per-client mutation buckets (session user id when signed in, else client IP) plus a generous
 * overall ceiling, so one noisy client cannot exhaust everyone's budget. The payment webhook has its own bucket
 * in src/app/api/webhooks/payments/route.ts. Rows live in the RateLimit table; expired rows are pruned here
 * occasionally so the table stays bounded.
 */
async function mutationRateLimit(req: Request) {
  const user = await viewer();
  for (const [key, max, win] of mutationBuckets(user?.id ?? null, clientIp(req))) await rateLimit(key, max, win);
  if (Math.random() < 0.01) {
    try {
      await db.rateLimit.deleteMany({ where: { expiresAt: { lt: new Date(Date.now() - 3600_000) } } });
    } catch {
      // Best-effort housekeeping; never fail the request over it.
    }
  }
}
async function handler(
  req: Request,
  context: { params: Promise<{ path: string[] }> },
) {
  try {
    const { path } = await context.params;
    const route = path.join("/");
    const url = new URL(req.url);
    const mutating = req.method !== "GET";
    if (mutating) {
      checkOrigin(req);
      await mutationRateLimit(req);
    }
    // Sign-up gate, server side: every mutation needs a signed-in user unless it is part of signing in or one of
    // the few deliberately public endpoints. Checked before any lookup, so anonymous callers always get 401
    // (never a 404 that reveals whether an id exists). See tests/auth-gate-server.test.ts.
    if (mutating && !ANONYMOUS_MUTATIONS.has(route) && !(await viewer()))
      throw new HttpError(401, "Please sign up or log in to continue.");
    if (!mutating && route === "plans") return NextResponse.json(launchCatalogue());
    const discovered = await discoveryDispatch(req, path);
    if (discovered) return discovered;
    const call = { req, path, route, url };
    if (req.method === "GET") {
      const response = await getRoutes(call);
      if (response) return response;
    }
    if (req.method === "POST") {
      const open = await signInRoutes(call);
      if (open) return open;
      const user = await requireUser();
      await rateLimit("user:" + user.id, 100);
      for (const area of [accountRoutes, postRoutes, subscriptionRoutes, messageRoutes, staffActionRoutes]) {
        const response = await area(call, user);
        if (response) return response;
      }
    }
    throw new HttpError(404, "Endpoint not found.");
  } catch (error) {
    if (error instanceof HttpError && error.status === 400 && req.url.includes("/api/auth/verify"))
      slack.notifyVerifyFailed(error.message);
    if (error instanceof HttpError)
      return NextResponse.json(
        { ...error.details, error: error.message },
        { status: error.status },
      );
    if (error instanceof z.ZodError) {
      const isAuth = req.url.includes("/api/auth/");
      return NextResponse.json(
        {
          error: error.issues
            .map((e) => (isAuth || !e.path.length ? e.message : `${e.path.join(".")}: ${e.message}`))
            .join(" "),
        },
        { status: 400 },
      );
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2002")
        return NextResponse.json(
          { error: "Someone already uses that, or you already sent it. Change it and try again." },
          { status: 409 },
        );
      if (error.code === "P2034")
        return NextResponse.json(
          { error: "A concurrent update occurred. Please try again." },
          { status: 409 },
        );
      if (error.code === "P2025")
        return NextResponse.json(
          { error: "Record not found." },
          { status: 404 },
        );
    }
    const requestId = logServerError(req, error);
    return NextResponse.json(
      { error: "Something went wrong. Please try again.", requestId },
      { status: 500, headers: { "x-request-id": requestId } },
    );
  }
}
async function privateHandler(
  req: Request,
  context: { params: Promise<{ path: string[] }> },
) {
  const response = await withAnalyticsRequest(req, () => handler(req, context));
  response.headers.set("Vary", "Cookie");
  if (response.headers.has("Cache-Control")) return response;
  // Anonymous reads of public discovery listings (no session cookie) may be cached briefly by the browser and any
  // shared cache; everything else, and every signed-in response, stays private.
  const path = (await context.params).path ?? [];
  const anonymous = !/(?:^|;\s*)fo_session=/.test(req.headers.get("cookie") ?? "");
  const cacheable =
    req.method === "GET" &&
    response.status === 200 &&
    anonymous &&
    !new URL(req.url).searchParams.has("invite") &&
    PUBLIC_CACHEABLE.has(path[0] ?? "") &&
    !path.some((s) => PRIVATE_SEGMENTS.has(s));
  response.headers.set(
    "Cache-Control",
    cacheable ? "public, max-age=30, s-maxage=60, stale-while-revalidate=300" : "private, no-store",
  );
  return response;
}
const PUBLIC_CACHEABLE = new Set(["geo", "cities", "events", "organizers", "artists", "venues", "communities", "discover"]);
// "suggest" (cities/suggest) answers from the visitor's location headers, so no shared cache may keep it.
const PRIVATE_SEGMENTS = new Set(["me", "mine", "manage", "attendees", "rsvps", "invites", "check-in", "dashboard", "calendar", "ics", "export", "saved", "suggest"]);
export const GET = privateHandler;
export const POST = privateHandler;
