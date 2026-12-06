import * as Sentry from "@sentry/nextjs";

// Next.js boot hook. Loads the Sentry server/edge SDK config for the runtime, then (Node.js only) counts in-flight
// requests and, once per server start, posts the deployed git SHA to #deploys when it changed since the last
// recorded deploy (stored in PlatformSetting ops.deploy.sha, so restarts of the same build stay quiet).
export async function register() {
  if (process.env.NEXT_RUNTIME === "edge") {
    await import("../sentry.edge.config");
    return;
  }
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  await import("../sentry.server.config");
  // Count in-flight requests so background imports back off while visitors are served (lib/request-load.ts).
  const { installRequestCounter } = await import("@/lib/request-load");
  installRequestCounter();
  if (process.env.NODE_ENV !== "production") return;
  const { announceDeploy } = await import("@/lib/slack-ops");
  setTimeout(() => void announceDeploy(), 5_000).unref?.();
}

// Server Component, route handler and server action errors (Next.js onRequestError hook).
export const onRequestError = Sentry.captureRequestError;
