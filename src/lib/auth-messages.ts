// Client-side helpers shared by the landing page and the auth screens.
const EMAIL_CODE_TIP = "Please try again or sign in with an email code instead.";

export const OAUTH_ERRORS: Record<string, string> = {
  oauth_cancelled: `Sign-in was cancelled. You can try again or use an email code instead.`,
  oauth_suspended:
    "This account is suspended or scheduled for deletion. If you asked to delete it, you can still restore it at /account/restore.",
  oauth_email_unverified:
    "An account with this email already exists. Sign in with an email code first; the provider did not verify this email.",
  oauth_email_missing: `Your provider did not share an email address. ${EMAIL_CODE_TIP}`,
  oauth_rate_limited: "Too many sign-in attempts right now. Please wait a minute and try again.",
  oauth_unavailable: `That sign-in option is not available right now. ${EMAIL_CODE_TIP}`,
  oauth_state_expired: `Your sign-in session timed out after 10 minutes. ${EMAIL_CODE_TIP}`,
  oauth_state_missing: `Your browser did not keep the sign-in session (check cookies). ${EMAIL_CODE_TIP}`,
  oauth_state_invalid: `Your sign-in session could not be verified. ${EMAIL_CODE_TIP}`,
  oauth_state_mismatch: `Your sign-in session could not be verified. ${EMAIL_CODE_TIP}`,
  oauth_code_missing: `The provider did not finish signing you in. ${EMAIL_CODE_TIP}`,
  oauth_token_exchange_failed: `We couldn't confirm your sign-in with that provider. ${EMAIL_CODE_TIP}`,
  oauth_id_token_invalid: `We couldn't confirm your sign-in with that provider. ${EMAIL_CODE_TIP}`,
  oauth_issuer_invalid: `We couldn't confirm your sign-in with that provider. ${EMAIL_CODE_TIP}`,
  oauth_audience_invalid: `We couldn't confirm your sign-in with that provider. ${EMAIL_CODE_TIP}`,
  oauth_token_expired: `Your sign-in response expired. ${EMAIL_CODE_TIP}`,
  oauth_nonce_mismatch: `We couldn't confirm your sign-in with that provider. ${EMAIL_CODE_TIP}`,
  oauth_subject_missing: `We couldn't confirm your sign-in with that provider. ${EMAIL_CODE_TIP}`,
  oauth_failed: `We couldn't finish signing you in with that provider. ${EMAIL_CODE_TIP}`,
};

/** Safe same-origin ?next= target, defaulting to /home. */
export const oauthNext = (search?: string) => {
  const qs = search ?? (typeof window === "undefined" ? "" : location.search);
  const n = new URLSearchParams(qs).get("next");
  return n && /^\/(?![/\\])/.test(n) && !/[\u0000-\u001f\u007f\\]/.test(n) ? n : "/home";
};

/** Friendly message for an ?error=oauth_* redirect, or "". */
export const oauthErrorMessage = (search?: string) => {
  const qs = search ?? (typeof window === "undefined" ? "" : location.search);
  const e = new URLSearchParams(qs).get("error");
  return e?.startsWith("oauth_")
    ? (OAUTH_ERRORS[e] ?? `Sign-in with that provider didn't go through. ${EMAIL_CODE_TIP}`)
    : "";
};
