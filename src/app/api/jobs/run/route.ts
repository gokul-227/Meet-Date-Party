// POST /api/jobs/run (Authorization: Bearer JOB_SECRET): claims the refresh run slot and answers 202 at once;
// the job (past-event cleanup + a ~20 min import slice) continues in the background in this Node process.
import { NextResponse } from "next/server";
import { jobAuthorized } from "@/lib/jobs/auth";
import { executeRun, startRun } from "@/lib/jobs/refresh";
import { jsonLog } from "@/lib/aggregation/pipeline";
import { logServerError } from "@/lib/ops-log";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!jobAuthorized(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    return await accept();
  } catch (e) {
    const requestId = logServerError(req, e, "jobs/run");
    return NextResponse.json({ error: "Job start failed", requestId }, { status: 500, headers: { "x-request-id": requestId } });
  }
}

async function accept() {
  const run = await startRun("http");
  if (!run) return NextResponse.json({ status: "already-running" }, { status: 409 });
  void executeRun(run.id).catch((e) => jsonLog("error", "refresh job background error", { runId: run.id, error: (e as Error).message }));
  return NextResponse.json({ status: "accepted", runId: run.id }, { status: 202 });
}
