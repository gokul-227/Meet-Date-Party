// Client-side helpers shared by the landing page and the auth screens.
export const OAUTH_ERRORS: Record<string, string> = {
  oauth_cancelled: "Sign-in was cancelled.",
  oauth_suspended: "This account is suspended or scheduled for deletion. If you asked to delete it, you can still restore it at /account/restore.",
  oauth_email_unverified:
    "An account with this email already exists. Sign in with an email code first; the provider did not verify this email.",
  oauth_email_missing: "Your provider did not share an email address.",
  oauth_rate_limited: "Too many requests. Try again later.",
  oauth_unavailable: "That sign-in option is not available.",
};
/** Safe same-origin ?next= target, defaulting to /home. */
export const oauthNext = () => {
  if (typeof window === "undefined") return "/home";
  const n = new URLSearchParams(location.search).get("next");
  return n && /^\/(?![/\\])/.test(n) ? n : "/home";
};
/** Friendly message for an ?error=oauth_* redirect, or "". */
export const oauthErrorMessage = () => {
  if (typeof window === "undefined") return "";
  const e = new URLSearchParams(location.search).get("error");
  return e?.startsWith("oauth_") ? (OAUTH_ERRORS[e] ?? "Sign-in with that provider failed. Please try again.") : "";
};
