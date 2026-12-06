# Account deletion, grace period and data export (SEC-003, SEC-009, SEC-010, SEC-017)

Date: 2026-12-06. Not committed or deployed.

## What was built
- **Migration** `prisma/migrations/20261216090000_account_deletion` (additive): `User.deletionRequestedAt`, `deletionScheduledFor`, `deletedAt` + index on `deletionScheduledFor`.
- **Library** `src/lib/account/deletion.ts`: `requestDeletion`, `cancelDeletion`, `purgeUser` (shared with admin), `purgeDueAccounts`, `exportUser`. `src/lib/account/dating.ts` talks to the dating DB via `DATING_DATABASE_URL` (already set for web and worker in compose files). `src/lib/account/http.ts`: Origin check + error shape for the new routes.
- **Routes** (file-based, win over the catch-all):
  - `POST /api/account/delete` `{confirmation:"DELETE"}`: current session required; sets suspended=true (existing `suspended` filters hide profile, posts, comments, go-together), revokes every session and account token, stops subscription renewals, hides the dating profile and ends dating sessions, clears the cookie. Returns `scheduledFor` (now + 30 days).
  - `POST /api/account/delete/cancel` `{email, code}`: "sign in again to cancel". Verifies a one-time code (WorkOS Magic Auth or builtin LoginCode, same rate limits as verify), restores the account, creates a session.
  - `GET /api/account/export`: JSON download of profile, settings, posts, comments, messages sent, events created, RSVPs, invites, outings, communities, follows, likes, bookmarks, saved items, stories, reviews, blocks, reports filed, subscriptions, payments, payouts, purchases, tips, tiers, notifications, media URLs (`/api/media/<id>`) and dating data (profile, preferences, photos metadata, likes, passes, matches, messages sent, blocks, reports, subscriptions).
- **Sign-in behaviour for pending deletion**: normal sign-in is refused. Builtin code sign-in returns "This account is scheduled for deletion. To cancel, restore it at /account/restore." (`src/lib/login-code.ts`); WorkOS/OAuth paths still say "suspended", so the sign-in form and `oauth_suspended` message now link to `/account/restore`. Page `/account/restore` (`src/app/account/restore/page.tsx`, `src/components/account/restore-account.tsx`) shows the purge date and runs the code flow.
- **Purge**: `purgeUser` deletes sessions, OAuth links, tokens, login codes, Slack identity, messages sent, stories, posts (posts someone bought are blanked and removed, kept for the purchase record), comments, likes, bookmarks, follows, blocks, participations, notifications, RSVPs, invites, outings hosted, memberships, reviews, age checks, profiles and settings; unlinks events/organizers/venues; clears tip notes; deactivates tiers; cancels subscriptions; anonymises support tickets; turns the User row into an anonymous tombstone (`deleted+<id>@deleted.invalid`, `deleted_<id>`, "Deleted member", `deletedAt`); deletes Media rows, then storage objects (`deleteStoredObjects`, added at the end of `src/lib/storage.ts`); marks the dating user `status='deleted'`.
  Kept (anonymised through the tombstone): PaymentTransaction, Subscription, Payout, Tip, PostPurchase, Report, AuditLog, owned Communities.
- **Schedule**: `scripts/job-worker.ts` runs `purgeDueAccounts` hourly; `executeRun` (`src/lib/jobs/refresh.ts`, the 2-hourly cron) also runs it after event cleanup, so non-queue deployments are covered.
- **SEC-010**: `deleteUser` in `src/lib/admin/users.ts` now calls `purgeUser` (admins still must be demoted first).
- **SEC-009 (dating)**: `modules/dating/src/server/purge.ts` hard-deletes the users row (cascades photos rows, messages, likes, passes, matches, DOB, prompts, orientation etc.; reports/moderation keep a nulled reference) and unlinks photo files. `DELETE /api/v1/account` now purges immediately; `main.ts` sweeps `status='deleted'` users hourly (covers main-app purges and old soft-deleted rows, because only the dating container has the photo volume).
- **UI**: Settings › Account (`src/components/account/account-deletion.tsx`, CSS `account-deletion.css`): Download my data, Delete account with consequences, type-DELETE dialog and the purge date; after deletion it goes to `/account/restore?scheduled=…` with the cancel option.
- **Legal**: terms §8 and privacy §5/§6 describe the grace period, restore, what is deleted, what is kept, and the export.

## Tests
`tests/account-deletion.test.ts` (DB): request, admin refusal, cancel inside/outside grace, cancel route with email code, export, purge (content, media file, anonymised payments, cancelled subscription), admin delete with payments. Dating `backend.test.ts` deletion test now asserts rows are gone.
Results: typecheck, typecheck:dating, lint (0 errors), `npm test` 528/528, `npm run test:dating` 37/37.

## Known limits
- Admin suspension during a grace period is undone if the user restores (both use `suspended`).
- If the main-app purge cannot reach the dating DB, the dating account stays hidden but not marked; re-run is not automatic for that user (logged).
- Stripe customer/subscription objects at Stripe are not deleted; renewals are stopped in our DB only.

## Follow-up: owner decisions (2026-12-06)
1. **Stripe**: the dating purge (`modules/dating/src/server/purge.ts`) cancels live dating subscriptions through the existing client (`BillingProvider.cancelSubscription`, added to `billing.ts`; `resource_missing` counts as already cancelled). The Stripe customer is kept. If Stripe fails or is not configured, the purge does not run and is retried on the next hourly sweep. Main-app subscriptions have no Stripe ids (sandbox/DB only), so they are cancelled in the DB. Tests use a fake provider; no Stripe calls.
2. **Messages are kept** but blanked, with a marker: main `Message.deletedAt` (body ""), dating `messages.deleted_at` (body " ", because of the existing 1-2000 length CHECK). The UI shows "Message deleted" (`messages-page.tsx`, `soc-chat.tsx`, conversation previews, `dating-app.tsx`). Note: dating chats with an ended match are not listed (existing behaviour), so in dating the label shows only where such messages are still rendered.
3. Events, organizers, claimed venues and communities stay owned by the tombstone, now named "Deleted user". Conversation participation is kept.
4. Age-verification records are deleted (unchanged). 5. 30 days; filed reports are kept, anonymised.
6. **Dating-only deletion** has the grace period: `DELETE /api/v1/account` sets status='deleted' (hidden at once, sessions revoked), due in 30 days. `GET /unified/me` returns `pendingDeletion`, and the dating page offers "Restore my dating profile" (`POST /api/v1/unified/restore`). After the purge the users/profiles rows stay as a "Deleted user" tombstone (DOB NULL, photos/likes/passes/blocks/preferences/verification deleted), and the identity link is removed so the person can enrol again.
- **Admin suspension is never lifted by a restore**: `User.suspendedBeforeDeletion`; the console `setSuspended` records the decision while deletion is pending and keeps the account hidden; legacy `admin.suspend`/`admin.unsuspend` audit rows since the request are also checked. Dating keeps a moderation status set during the grace period.
- **Dating purge retry**: main `User.datingPurgePending` stays true when the dating DB cannot be reached; `purgeDueAccounts` retries it. On the dating side, failed purges stay due (`purged_at IS NULL`) and the hourly sweep retries them.
- Migrations: `prisma/migrations/20261216090100_account_deletion_followup` (two booleans and Message.deletedAt); `modules/dating/migrations/004_account_deletion.sql` (deletion columns, messages.deleted_at, `dob` made nullable so it can be erased).
- Results: typecheck, typecheck:dating, lint (0 errors), `npm test` 530/530, `npm run test:dating` 39/39.
