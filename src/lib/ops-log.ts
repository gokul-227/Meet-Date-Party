// Server-error logging with a request id, plus a throttled Slack alert (slack.notifyServerError dedups per
// route and error name). Render sets `rndr-id` on every request; Cloudflare sets `cf-ray`.
import { randomUUID } from "node:crypto";
import * as slack from "./slack";

export function requestId(req: Request): string {
  const h = req.headers;
  const id = h.get("x-request-id") ?? h.get("rndr-id") ?? h.get("cf-ray");
  return id && /^[\w.:-]{1,128}$/.test(id) ? id : randomUUID();
}

/** Logs one JSON line (no bodies, no PII) and posts a throttled alert. Returns the request id for the response. */
export function logServerError(req: Request, error: unknown, scope = "api"): string {
  const id = requestId(req);
  const name = error instanceof Error ? error.name : "UnknownError";
  let pathname = "";
  try {
    pathname = new URL(req.url).pathname;
  } catch {}
  console.error(
    JSON.stringify({
      ts: new Date().toISOString(),
      level: "error",
      msg: `${scope} failure`,
      requestId: id,
      method: req.method,
      path: pathname,
      error: name,
      detail: error instanceof Error ? error.message.slice(0, 300) : undefined,
    }),
  );
  slack.notifyServerError(pathname, name);
  return id;
}
