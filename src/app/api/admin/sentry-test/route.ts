import * as Sentry from "@sentry/nextjs";
import { NextResponse } from "next/server";
import { checkOrigin, HttpError, requireAdmin } from "@/lib/security";
import { DEFAULT_ADMIN_HOST, hostOnly } from "@/lib/discovery/admin-host";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Admin-only Sentry test (verifies the Sentry -> Slack alert path). Served only on ADMIN_HOST: src/proxy.ts answers
// 404 for /api/admin/* on any other host, and this handler checks the host again. Signed-in ADMIN role required.
// Trigger from the admin console's browser devtools: fetch("/api/admin/sentry-test", { method: "POST" }).
export async function POST(req: Request) {
  const adminHost = process.env.ADMIN_HOST || DEFAULT_ADMIN_HOST;
  if (hostOnly(req.headers.get("x-forwarded-host") || req.headers.get("host")) !== hostOnly(adminHost))
    return new NextResponse("Not found", { status: 404 });
  try {
    checkOrigin(req);
    const admin = await requireAdmin();
    const eventId = Sentry.withScope((scope) => {
      scope.setTag("sentry_test", "admin");
      scope.setLevel("error");
      return Sentry.captureException(new Error(`Sentry test error (admin/sentry-test, ${new Date().toISOString()})`));
    });
    const delivered = await Sentry.flush(5000);
    console.info(JSON.stringify({ level: "info", msg: "sentry test event", eventId, actor: admin.id }));
    return NextResponse.json({ ok: true, eventId, delivered, enabled: Boolean(Sentry.getClient()?.getOptions().enabled) });
  } catch (e) {
    if (e instanceof HttpError) return NextResponse.json({ error: e.message }, { status: e.status });
    throw e;
  }
}
