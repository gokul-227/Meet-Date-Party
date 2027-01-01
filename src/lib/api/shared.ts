// Pieces every area of the member API uses.
import { z } from "zod";
import { db } from "@/lib/db";
import { HttpError } from "@/lib/security";
import { readBoundedBody } from "@/lib/request";
import { isReservedUsername } from "@/lib/usernames";

export const usernameFormat = z
  .string()
  .min(3)
  .max(30)
  .regex(/^[a-z][a-z0-9_]+$/, "Use lowercase letters, digits and underscores.");
export const username = usernameFormat.refine((v) => !isReservedUsername(v), "That username is reserved.");
export const id = z.string().min(1).max(100);
export async function json(req: Request) {
  const body = new TextDecoder().decode(await readBoundedBody(req, 65536));
  try {
    return JSON.parse(body);
  } catch {
    throw new HttpError(400, "Invalid JSON.");
  }
}
export async function notification(
  userId: string,
  type: string,
  text: string,
  href: string,
) {
  await db.notification.create({ data: { userId, type, text, href } });
}

/** One request, already checked for origin, rate limit and sign-in by src/app/api/[...path]/route.ts. */
export type ApiCall = { req: Request; path: string[]; route: string; url: URL };
