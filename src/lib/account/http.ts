// Shared plumbing for the file-based /api/account/* route handlers (same Origin check, rate limits and error
// shape as the catch-all in src/app/api/[...path]/route.ts).
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { HttpError, checkOrigin } from "@/lib/security";
import { readBoundedBody } from "@/lib/request";
import { logServerError } from "@/lib/ops-log";

export async function readJson(req: Request): Promise<unknown> {
  const text = new TextDecoder().decode(await readBoundedBody(req, 16_384));
  try {
    return text ? JSON.parse(text) : {};
  } catch {
    throw new HttpError(400, "Invalid JSON.");
  }
}

export async function handle(req: Request, scope: string, fn: () => Promise<Response>) {
  try {
    if (req.method !== "GET") checkOrigin(req);
    return await fn();
  } catch (e) {
    if (e instanceof HttpError) return NextResponse.json({ error: e.message }, { status: e.status });
    if (e instanceof ZodError) return NextResponse.json({ error: e.issues[0]?.message ?? "Invalid request." }, { status: 400 });
    const requestId = logServerError(req, e, scope);
    return NextResponse.json({ error: "Something went wrong.", requestId }, { status: 500, headers: { "x-request-id": requestId } });
  }
}
