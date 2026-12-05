// Next.js boot hook: once per server start, post the deployed git SHA to #deploys when it changed since the
// last recorded deploy (stored in PlatformSetting ops.deploy.sha, so restarts of the same build stay quiet).
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  // Count in-flight requests so background imports back off while visitors are served (lib/request-load.ts).
  const { installRequestCounter } = await import("@/lib/request-load");
  installRequestCounter();
  if (process.env.NODE_ENV !== "production") return;
  const { announceDeploy } = await import("@/lib/slack-ops");
  setTimeout(() => void announceDeploy(), 5_000).unref?.();
}
