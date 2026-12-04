// Bearer auth for /api/jobs/* (the Cloudflare Worker cron). Constant-time compare on SHA-256 digests,
// so neither length nor content leaks through timing. Disabled (always false) when JOB_SECRET is unset or short.
import { createHash, timingSafeEqual } from "node:crypto";

const digest = (s: string) => createHash("sha256").update(s).digest();

export function jobAuthorized(req: Request, secret = process.env.JOB_SECRET ?? "") {
  if (secret.length < 32) return false;
  const header = req.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  return timingSafeEqual(digest(token), digest(secret)) && token.length > 0;
}
