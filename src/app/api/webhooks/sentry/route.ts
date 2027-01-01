import { clientLimit } from "@/lib/client-limit";
import { NextResponse } from "next/server";
import { HttpError } from "@/lib/security";
import { readBoundedBody } from "@/lib/request";
import { notify } from "@/lib/slack";
import { createDeduper, formatSentryAlert, verifySentrySignature } from "@/lib/sentry-webhook";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Sentry internal integration webhook -> Slack (#mdp-alerts via the "errors" channel fallback). docs/ops/SENTRY.md.
const admit = createDeduper();

export async function POST(req: Request) {
  try {
    await clientLimit(req, "webhook:sentry", 120);
    const raw = new TextDecoder().decode(await readBoundedBody(req, 1_048_576));
    if (!verifySentrySignature(raw, req.headers.get("sentry-hook-signature"), process.env.SENTRY_WEBHOOK_SECRET))
      return NextResponse.json({ error: "Invalid signature." }, { status: 401 });
    let payload: unknown;
    try {
      payload = JSON.parse(raw);
    } catch {
      return NextResponse.json({ error: "Invalid JSON." }, { status: 400 });
    }
    const alert = formatSentryAlert(req.headers.get("sentry-hook-resource") ?? "", payload);
    if (!alert) return NextResponse.json({ ok: true, ignored: true });
    if (!admit(alert.key)) return NextResponse.json({ ok: true, duplicate: true });
    notify("errors.sentry", alert.text, alert.fields);
    return NextResponse.json({ ok: true });
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 400;
    return NextResponse.json({ error: e instanceof HttpError ? e.message : "Invalid webhook." }, { status });
  }
}
