# Admin wave 2 log (Phase 5, spec 9 / 9.1-9.3)

Date: 2026-12-06. Not committed.

## What changed

| Item | Change | Files |
|---|---|---|
| SEC-008 | Admin APIs (`/api/console`, `/api/admin-v2`, `/api/admin`, `/api/admin/action`, `/api/admin-sources`, `/api/dating/v1/admin`) return a JSON 404 on any host other than `ADMIN_HOST`. Server-side role checks are unchanged. | `src/lib/discovery/admin-host.ts` (`isAdminApi`), `src/proxy.ts` |
| SEC-012 | `writeAudit(..., tx)` plus a new `audited()` helper. The mutation and its audit row now run in one transaction for every console service: users, content, platform, support. Exceptions, which cannot share a DB transaction: the Stripe refund writes a `admin.billing.refund.request` row before the call and the result row after it; `purgeUser` already writes `account.purge` inside its own transaction; "run job now" is unchanged. | `src/lib/admin/core.ts`, `users.ts`, `content.ts`, `platform.ts`, `support.ts`, `billing.ts` |
| CODE-021 | A signed-in non-admin on `/admin*` now gets `notFound()` (HTTP 404) instead of a 200 "Staff only" page. | `src/app/[[...slug]]/page.tsx` |
| CODE-017 | Removed after grep and route checks. Dead because the console branch in `page.tsx` handles every `/admin` path first: `adminRoutes` in `page.tsx`; `AdminPanel` (`workspace-forms.tsx`) with its `/api/admin` fetch in `experience.tsx`; unused `AdminCommunities`, `AdminSeo`, `AdminAudit` and `AdminPayments` with their orphaned types. The legacy `GET /api/admin` and `POST /api/admin/action` APIs are kept, because the e2e suite still uses them. They are now host-gated and permission-checked. | as listed |
| SEC-007 | Additive `StaffRole` enum (`SUPPORT < MODERATOR < ADMIN < OWNER`) and `User.staffRole`. The migration sets every existing ADMIN to OWNER, so no one loses access. A staff account with no tier is treated as ADMIN. Permissions are enforced server-side per action in the console, admin-v2, admin-sources and legacy admin/action handlers. Only OWNER can grant, change or remove staff access (console, legacy and Slack). Slack `/mdp` is limited to the ADMIN and OWNER tiers. | `prisma/schema.prisma`, `prisma/migrations/20261217090000_staff_roles`, `src/lib/admin/permissions.ts`, `handler.ts`, `handlers/admin.ts`, `handlers/sources.ts`, `api/[...path]/route.ts`, `slack-identity.ts`, `slack-commands.ts` |
| Step-up | Deleting a user, changing staff access, refunds and bulk actions need a 6-digit code emailed to the acting admin. It reuses the login-code table under the key `stepup:<email>`, and the code is sent in the `x-step-up-code` header. Without a code the server returns 428. `ADMIN_STEP_UP=off` turns it off. Opening the console itself also needs a confirmation code, valid 12 hours per session and always on in production (see `docs/ops/STAFF_ACCESS.md`). | `handler.ts`, `components/admin/kit.tsx` |
| Masking | Emails in the user list, detail and staff views and in support tickets, plus ticket IPs, are masked server-side. "Show" calls `users/<id>/reveal` or `support/<id>/reveal`, each of which writes an `admin.pii.reveal` audit row. | `users.ts`, `support.ts`, `kit.tsx` (`Masked`), `ops.tsx` |
| Users UI | Search, role/status filters, sort (newest/oldest/username/name), paging, loading/error/empty states built on the ui `Skeleton`/`ErrorState`/`EmptyState`. The detail drawer adds role badges with tiers. Bulk sign-out, suspend and unsuspend: max 100 users, reason required, one audit row per user. CSV export: ADMIN+, max 5,000 rows, masked emails, protected against formula injection, audited. Actions are hidden on your own account. | `components/admin/people.tsx` |
| ConfirmDialog | Rebuilt on the ui `Modal`. It lists the consequences ("What happens"), takes a reason for the audit log, supports type-to-confirm, and shows the step-up code field. | `kit.tsx` |
| Dashboard | Shows only metrics with a stated definition and source (each KPI has a hint with its definition). Removed: "daily active" (sessions are never refreshed, so this is now "sign-ins, last 24 h"), "dating profiles" (always empty) and the combined 30-day revenue figure (it summed EUR and USD under one currency; see Billing › Revenue). | `ops.tsx`, `dashboard.ts` |
| Unified queue | `/admin/queue` is a read-only list that merges legacy post reports, reports-v2 and dating `reports` (read through `DATING_DATABASE_URL`). Each row links to the screen that acts on it. The stores themselves are unchanged. | `src/lib/admin/queue.ts`, `components/admin/queue.tsx`, `console.tsx`, `routes.ts` |

## Verification

- `tsc --noEmit` passes. `eslint`: 0 errors (the 23 warnings were already there). `vitest`: 558/558 pass, including the new `tests/admin-wave2.test.ts`, which covers host gating, the tier matrix, route-to-permission maps, OWNER-only staff grants, step-up 428s, audit rollback both ways, and masking.
- `next build` passes. It was run in an isolated copy so it would not disturb the other agents' `.next`.
- Screenshots: `.screenshots/wave2-admin/` covers dashboard, users, staff, queue and support at 1440 and 390, light and dark, plus the user detail view and the suspend confirm dialog. They were taken against a seeded local OWNER (`wave2owner`, local DB at 127.0.0.1 only). Live checks: public host `/api/console/users` returns 404; admin host without a session returns 401.
- `tests/e2e/api.spec.ts`: the admin context now sends `x-forwarded-host: <ADMIN_HOST>`, and the fan's `/api/admin` check now expects 404. The e2e suite was not run.

## Not done / follow-ups

- The dating admin (`/api/v1/admin/*`) still uses its own `users.role='admin'` flag in the dating DB. Tiers do not apply there yet.
- There is no MFA and no shorter admin session TTL (the rest of SEC-007).
- Bulk actions cover users only. Content bulk moderation was not added.

## QUESTIONS FOR OWNER

1. The migration made **every** current ADMIN an OWNER (the safe default). Should any of them be lowered to ADMIN, MODERATOR or SUPPORT? This is done from Staff & roles by an owner.
2. Step-up codes are **on** by default for deleting users, changing staff access, refunds and bulk actions. Keep them on, or set `ADMIN_STEP_UP=off`?
3. CSV export includes masked emails only. Do you want an OWNER-only export with full emails (needed for DSARs, but more sensitive)?
4. New staff granted through the legacy path or Slack start at SUPPORT. Is that the right default?
5. Slack `/mdp` is now limited to the ADMIN and OWNER tiers. Should moderators get read-only Slack commands?
