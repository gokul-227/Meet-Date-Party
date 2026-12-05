import { timingSafeEqual } from "node:crypto";
import * as Sentry from "@sentry/nextjs";

export const dynamic = "force-dynamic";

// Ops-only: sends one test error to Sentry. Requires `Authorization: Bearer <JOB_SECRET>`.
export async function POST(req: Request) {
  const secret = process.env.JOB_SECRET || "";
  const got = Buffer.from(req.headers.get("authorization") || "");
  const want = Buffer.from("Bearer " + secret);
  if (!secret || got.length !== want.length || !timingSafeEqual(got, want)) return new Response("Not found", { status: 404 });
  const id = Sentry.captureException(new Error("Sentry test error (ops/sentry-test)"));
  await Sentry.flush(5000);
  return Response.json({ ok: true, eventId: id });
}
