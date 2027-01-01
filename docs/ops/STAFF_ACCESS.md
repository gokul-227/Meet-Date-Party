# Staff console access

## How staff sign in

1. Sign in on the admin host with an email code, or with Google or Microsoft.
2. The console then asks staff to confirm it’s them: **Email me a code**, enter the 6-digit code, **Open the staff console**.
3. The confirmation belongs to that browser session and lasts 12 hours. Signing out, the session ending or
   "sign out everywhere" ends it too. After 12 hours the console asks for a new code.

The same confirmation is needed for every staff-only API (console, listings tools, dating moderation). Dangerous
actions (deleting users, changing staff access, refunds, bulk actions) still ask for their own code each time.

In production this cannot be switched off. `ADMIN_STEP_UP=off` turns the confirmation off only in local development.

Code: `src/lib/admin/staff-session.ts` (12-hour window), `POST /api/console/session/verify`, the screen
`src/components/admin/staff-verify.tsx`, and `staffUser()` in `modules/dating/src/server/unified.ts`.

## Turn on authenticator apps at the sign-in provider (owner)

The site has no passwords, so each staff member’s security depends on the account they sign in with. Both the
sign-in code and the confirmation code go to the staff member’s mailbox, so protect that mailbox and any Google or
Microsoft account used for signing in with an authenticator app.

- **Google account or Google Workspace mailbox:** myaccount.google.com → Security → 2-Step Verification → turn on,
  then add **Authenticator** (or a passkey). Workspace admins can enforce it: Admin console → Security →
  Authentication → 2-step verification → Allow and **Enforce** for the staff group.
- **Microsoft account or Microsoft 365 mailbox:** account.microsoft.com → Security → Advanced security options →
  Two-step verification → turn on, then add an authenticator app. Microsoft 365 admins can require it for staff with
  Security defaults or a Conditional Access policy that requires multifactor authentication.
- **Other mailbox providers:** turn on two-step verification with an authenticator app in the mailbox’s security
  settings. Do not use SMS as the only second step where an app is offered.

Checklist for each new staff member: authenticator app on, recovery codes stored safely, and only one mailbox used
for their staff account. Remove staff access in the console (Staff) when someone leaves.
