// Shared contract for every discovery-platform API handler (ADR-003).
// A handler receives the parsed request context and returns a Response, or null when the route is not its own.
import { NextResponse } from "next/server";
import { z } from "zod";
import type { User } from "@prisma/client";
import { HttpError } from "@/lib/security";
import { readBoundedBody } from "@/lib/request";
import { STAFF_VERIFY_MESSAGE, staffStepUpRequired } from "@/lib/admin/staff-session";

export type Ctx = {
  req: Request;
  method: "GET" | "POST";
  path: string[]; // e.g. ["events", "abc", "rsvp"]
  route: string; // path joined with "/"
  url: URL;
  user: User | null; // resolved once per request
  staffVerified?: boolean; // staff only: the session confirmed a step-up code within 12 h (src/lib/admin/staff-session.ts)
};
export type Handler = (ctx: Ctx) => Promise<Response | null>;

export const ok = (data: unknown, status = 200) => NextResponse.json(data, { status });

export async function body<T extends z.ZodTypeAny>(req: Request, schema: T, maxBytes = 65536): Promise<z.infer<T>> {
  const text = new TextDecoder().decode(await readBoundedBody(req, maxBytes));
  let parsed: unknown;
  try {
    parsed = text ? JSON.parse(text) : {};
  } catch {
    throw new HttpError(400, "Invalid JSON.");
  }
  return schema.parse(parsed);
}

export function signedIn(ctx: Ctx): User {
  if (!ctx.user) throw new HttpError(401, "Please sign in to continue.");
  return ctx.user;
}
export function admin(ctx: Ctx): User {
  const u = signedIn(ctx);
  if (u.role !== "ADMIN") throw new HttpError(403, "Administrator access required.");
  requireStaffVerified(ctx);
  return u;
}

/** Staff console APIs need a session that confirmed a fresh step-up code (F054). */
export function requireStaffVerified(ctx: Pick<Ctx, "staffVerified">) {
  if (staffStepUpRequired() && !ctx.staffVerified) throw new HttpError(403, STAFF_VERIFY_MESSAGE);
}

export const q = (ctx: Ctx, key: string, max = 100) => ctx.url.searchParams.get(key)?.slice(0, max) ?? undefined;
export function qInt(ctx: Ctx, key: string, def: number, min: number, max: number) {
  const n = Number(ctx.url.searchParams.get(key));
  return Number.isFinite(n) && ctx.url.searchParams.has(key) ? Math.min(max, Math.max(min, Math.trunc(n))) : def;
}
export function qFloat(ctx: Ctx, key: string) {
  const v = ctx.url.searchParams.get(key);
  if (v === null || v === "") return undefined;
  const n = Number(v);
  return Number.isFinite(n) ? n : undefined;
}

export function slugify(input: string, suffix = true) {
  const base =
    input
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "item";
  return suffix ? `${base}-${Math.random().toString(36).slice(2, 8)}` : base;
}

export const idSchema = z.string().min(1).max(100);
export const httpUrl = z
  .string()
  .max(2000)
  .refine((v) => {
    if (!v) return true;
    if (!/^https?:\/\//i.test(v) || !URL.canParse(v)) return false;
    const url = new URL(v);
    return !url.username && !url.password;
  }, "Enter a valid HTTP or HTTPS URL without credentials.");
