// Server half of the sign-up gate (used by src/app/api/[...path]/route.ts).
/** POST routes that work without a session: sign-in steps, the public contact form and gate telemetry. */
export const ANONYMOUS_MUTATIONS = new Set([
  "auth/code/request",
  "auth/code/verify",
  "auth/login",
  "auth/register",
  "auth/forgot",
  "auth/reset",
  "auth/logout",
  "auth/verify",
  "auth/suspension/appeal", // needs the short-lived token a verified email code returns
  "auth/oauth/complete", // pending (not yet confirmed) accounts; checked with pendingViewer()
  "contact",
  "gate-events",
  "analytics/visit", // anonymous page-view counts: closed names and values, nothing returned
]);

export const anonymousMutationAllowed = (route: string) => ANONYMOUS_MUTATIONS.has(route);
