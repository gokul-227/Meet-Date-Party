// GET /api/version: the running git SHA (Render sets RENDER_GIT_COMMIT) and process start. Public, no secrets.
import { NextResponse } from "next/server";
import { gitSha } from "@/lib/slack-ops";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const started = new Date().toISOString();

export function GET() {
  return NextResponse.json({ sha: gitSha() || null, started }, { headers: { "cache-control": "no-store" } });
}
