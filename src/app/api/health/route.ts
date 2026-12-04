// GET /api/health: uptime probe. 200 {"status":"ok"} when the DB answers SELECT 1 within 2 s, else 503.
import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "no-store" };

export async function GET() {
  const started = Date.now();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      db.$queryRaw`SELECT 1`,
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error("db timeout")), 2000);
      }),
    ]);
    return NextResponse.json({ status: "ok", db: "ok", ms: Date.now() - started }, { headers });
  } catch {
    return NextResponse.json({ status: "unavailable", db: "error", ms: Date.now() - started }, { status: 503, headers });
  } finally {
    clearTimeout(timer);
  }
}

export const HEAD = GET;
