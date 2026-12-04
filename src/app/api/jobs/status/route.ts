// GET /api/jobs/status (Authorization: Bearer JOB_SECRET): the last refresh runs, newest first.
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { jobAuthorized } from "@/lib/jobs/auth";
import { JOB_KIND } from "@/lib/jobs/refresh";
import { logServerError } from "@/lib/ops-log";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if (!jobAuthorized(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const limit = Math.min(50, Math.max(1, Number(new URL(req.url).searchParams.get("limit")) || 10));
  try {
    const runs = await db.jobRun.findMany({ where: { kind: JOB_KIND }, orderBy: { startedAt: "desc" }, take: limit });
    return NextResponse.json({ runs });
  } catch (e) {
    const requestId = logServerError(req, e, "jobs/status");
    return NextResponse.json({ error: "Status unavailable", requestId }, { status: 500, headers: { "x-request-id": requestId } });
  }
}
