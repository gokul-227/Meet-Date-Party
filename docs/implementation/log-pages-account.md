# Wave 3: account, messaging and auth pages

Scope: `/messages` (list and thread), `/notifications`, `/settings`, `/login`, `/register`, `/verify-email`,
`/complete-profile`, `/account/restore`, legal pages, error/404. Direction: evolve the current look, light and dark.
No routes, auth semantics or business logic changed, except the sign-in hardening the owner asked for (below).
Nothing is committed.

## Changes

| Area | Change | Files |
| --- | --- | --- |
| Messages | Rewritten on the primitives in a new `messages.css` (`msg-*`). The list shows unread count badges, bold unread rows, a time per row, search by name or username, and an empty state with an action. The thread has day separators (Today, Yesterday, weekday, date), a time under each run of bubbles, grouped bubble corners, a loading skeleton, an error state with Retry, and a first-message state. "Earlier messages" keeps the scroll position, and polling and sending no longer drop older pages (`mergeNewest`). | `pages/messages-page.tsx`, `pages/messages.css` |
| Messages: send | Text-only messages are sent optimistically ("Sending…", then "Not sent · Retry / Discard"). When the network fails and no HTTP status comes back, the bubble says "Not confirmed", and Retry first checks whether the message arrived, so no duplicate is sent. Media is not optimistic: it waits for the server. The composer is an auto-growing textarea (Enter sends on keyboard devices, Shift+Enter adds a new line) with an upload spinner and a thumbnail of the attachment. Thread polling pauses while the tab is hidden. | same |
| Notifications | A new `notifications.css` (`ntf-*`). Notifications are grouped into Today, Yesterday, This week and Earlier. There is an "N unread" status, a Dating tab (shown when there are dating items), and a "Dating" tag that replaces the "Dating: " prefix. Server-side collapsing of dating messages is unchanged. The mark-all button shows a loading state, and unread rows have screen-reader text. | `pages/notifications-page.tsx`, `pages/notifications.css` |
| Settings | New `account/settings.tsx` with these sections: Profile, Notifications, Privacy & safety (now includes Blocked people from `GET/POST /api/blocks`, with confirm and toast on unblock), Appearance, Sign-in & email, Subscriptions (links to /subscriptions, /dating/plans and /creator/settings), and Your data & account. The `settings` payload is the same as before. Saving moves to a save bar that becomes sticky when there are unsaved changes and offers Discard. Toggles use the `Switch` primitive. The old `SettingsForm` in workspace-forms.tsx is no longer used but was left in place because that file is shared. | `account/settings.tsx`, `account/settings.css`, `account/pages.tsx` |
| Danger zone | Delete account sits in a red-outlined zone. axe: the shared `.ui-btn--danger` fills with light red `--danger` in dark mode, so white text failed contrast. Account pages now use `acc-danger-btn` (#b91c1c in both themes). | `account/account-deletion.*` |
| CODE-011 | `/verify-email` with no token or a malformed one never POSTs. It shows "This link is incomplete" and a "Request a new link" button (goes to /settings#email). Valid tokens show loading, then success or a friendly error, and the API is called directly, so the misleading "Saved successfully" no longer appears. | `account/auth.tsx` |
| Login / sign-up (owner request) | RAP-style layout: brand and tagline, a two-line headline, a paragraph and 3 feature rows (events, going out together, dating) on the left, and a white card on the right. The card says "Welcome back" on /login and "Join Meet-Date-Party" on /register. Google and Microsoft are pill buttons, followed by "or use an email code", then "Email me a sign-in code", "New here? Create an account" (keeps `next=`) and "Having trouble signing in?" (links to /contact). The footer reads Terms · Privacy · Impressum · "Meet-Date-Party · 2026". The code step (6-digit OTP, resend cooldown, use a different email) was already in place. On phones the card comes first. | `account/auth.tsx`, `account/code-sign-in.tsx`, `account/account.css` |
| Sign-in backend (owner request) | WorkOS Magic Auth and Google/Microsoft OAuth were already in place (`AUTH_PROVIDER=workos`, builtin fallback). Fixed: the WorkOS verify path skipped the **pending-deletion** check. It now refuses and points to /account/restore, the same as builtin. Added: the **admin host is existing-accounts-only** on both paths. No code is sent for unknown emails (the response is the same either way), and verify refuses to create an account. Added `magicAuthError()`, which maps rate-limit (429), expired, invalid and outage errors to friendly messages. Our per email+IP / IP / email rate limits still run before the WorkOS send. No Radar, SSO, Directory Sync or other paid WorkOS features are called. | `lib/workos.ts`, `app/api/[...path]/route.ts`, `tests/workos.test.ts` |
| Restore | The page has the brand, a step indicator (Email, Code), a resend cooldown, "Use a different email", "Back to sign in" and a digits-only code field. The flow and APIs are the same. | `account/restore-account.tsx`, `account-deletion.css` |
| Legal, 404, error | Checked at all widths and themes: no overflow and no serious axe issues. No change needed. | — |

## Verification

- `npm run typecheck` passes. `npm run lint` shows 0 errors (27 warnings, none in the files changed here). `npm test` passes: 48 files, 568 tests, including 2 new WorkOS tests (error mapping, admin-host detection). `npm run build` passes.
- Sweep: `.screenshots/wave3-account/sweep.mjs`, signed in as the seeded local user maya@followersonly.test (local DB only). It produced 128 screenshots: 16 routes × 1440/768/390/320 × light/dark. There is no page-level horizontal overflow anywhere. The settings section nav is a deliberate horizontal scroll strip below 900px, and the script flags it. axe (wcag2a/aa at 1440 and 390, both themes) finds no serious or critical issues after the fix above. The baseline had the danger-button contrast issue.
- Not exercised live: Google/Microsoft buttons (no WorkOS keys locally, so the builtin path renders without OAuth buttons) and optimistic-send failure states (checked in code only).

## Page completion tracker (spec section 18)

Steps: 1 discovered · 2 understood · 3 issues documented · 4 planned · 5 UI implemented · 6 desktop verified · 7 mobile verified · 8 interactions verified · 9 regression tests · 10 docs

| Page | 1-5 | 6 | 7 | 8 | 9 | 10 |
| --- | --- | --- | --- | --- | --- | --- |
| /messages (list + thread) | done | done | done | partial (send/retry not driven by script) | none (UI) | done |
| /notifications | done | done | done | partial | none | done |
| /settings | done | done | done | partial (save, unblock by inspection) | none | done |
| /login, /register | done | done | done | partial (OAuth not available locally) | workos.test.ts | done |
| /verify-email | done | done | done | done (no-token, bad-token) | none | done |
| /complete-profile | unchanged copy/layout via AuthPanel | done | done | not run | existing | done |
| /account/restore | done | done | done | partial | existing | done |
| /about /contact /terms /privacy /impressum | checked, no change | done | done | n/a | n/a | done |
| 404 / error | checked, no change | done | done | n/a | n/a | done |
| /safety | no such route outside /dating/safety (dating owner) | — | — | — | — | done |

## QUESTIONS FOR OWNER

1. There is no top-level `/safety` page. Only `/dating/safety` exists, and it belongs to the dating owner. Settings links to it. Should there be a site-wide safety page?
2. The shared `.ui-btn--danger` primitive fails contrast in dark mode for every page that uses it. Can the design-system owner switch it to a fixed deep red (as `acc-danger-btn` does)?
3. Messages have no read receipts because the API does not expose per-message read state. Should we add them?
4. Should phones show the sign-in card before the pitch? (Implemented that way; RAP stacks the pitch first.)
5. Should `/login` hide the app shell (left rail and bottom bar) like RAP's standalone page? That needs a change in experience.tsx, which is shared, so I did not make it.
