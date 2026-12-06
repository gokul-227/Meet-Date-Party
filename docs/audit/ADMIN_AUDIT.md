# Admin capability audit (read-only)

Date: 2026-12-06. Spec: `meet-date-party-redesign.md` section 9 (list), 9.1-9.3. Source review only; nothing was run against production.

There are four admin surfaces:
1. **Staff console API** `/api/console/<module>` — `src/lib/admin/handler.ts` (+ services in `src/lib/admin/*.ts`), UI `src/components/admin/console.tsx`, screens list `src/lib/admin/routes.ts`.
2. **Admin v2 API** `/api/admin-v2/<module>` — `src/lib/discovery/handlers/admin.ts` (events, venues, organizers, communities, reports, age, payments, payouts, subscriptions, analytics, seo, categories, config, audit).
3. **Legacy** `GET /api/admin`, `POST /api/admin/action` — `src/app/api/[...path]/route.ts:184-187, 1118-1210`.
4. **Dating admin** `/api/v1/admin/*` — `modules/dating/src/server/app.ts:1233-1566` (verifications, overview/user search, user status, photos, reports). Plus Slack `/mdp` (same services, `src/lib/slack-service.ts`, `src/lib/slack-commands.ts`).

Host gating: `/admin` pages only on `ADMIN_HOST` (`src/proxy.ts`, `src/lib/discovery/admin-host.ts`), page-level role check in `src/app/[[...slug]]/page.tsx:109-115`. Every admin API checks `role === "ADMIN"` server-side before routing (`src/lib/admin/core.ts:9-14`, `src/lib/discovery/http.ts` `admin()`), so hiding is not the only control. Admin APIs are not host-restricted (SEC-008).

## Capability matrix

| Spec 9 item | Status | Evidence | Notes / gaps |
|---|---|---|---|
| Dashboard | Exists | `src/lib/admin/dashboard.ts:20-83` (`kpis`, `charts`, `health`); `handlers/admin.ts` `overview` | Metric definitions should be documented next to each KPI (spec 9.1 "verified definition"). |
| Analytics | Partial | `handlers/admin.ts` `analytics`; `dashboard.charts()`; `platform.usageReport()` | Basic counts/time series; no retention/engagement cohorts, no export. |
| User management (search/filter/sort/paginate) | Exists | `src/lib/admin/users.ts` `listUsers`, `userFilter`; `core.ts:27-33` paging | Sorting options limited; dating users searched separately (`app.ts:1440-1480`). Two user lists for one person in unified mode. |
| User details | Exists | `users.ts` `userDetail` (sessions, subscriptions, purchases, tips, reports, audits, Slack links) | Full email shown, no masking (spec 9.3 "sensitive data masking"). Dating profile not shown in the same view. |
| Account status (suspend/unsuspend/sign-out) | Exists | `handler.ts:63-65`, `users.ts`; dating `app.ts:1485-1514` | Suspend revokes sessions. Separate status in dating DB. |
| Delete user | Partial | `handler.ts:70-74`, `users.ts:98-110` | Typed `DELETE` confirm, audited; fails (409) for users with payments/reports/content; media files not removed (SEC-010). |
| Moderation | Exists | Posts/comments/communities/outings/events/blocks in `handler.ts:79-93`; report actions for 8 target types `handlers/admin.ts:185-205`; dating photos `app.ts:1516-1550` | Automatic pre-screen in `src/lib/discovery/admin-moderation.ts`. No bulk actions. |
| Reports | Exists | `handlers/admin.ts` `reports`; legacy `resolve/dismiss` in `route.ts:1180-1187`; dating `app.ts:1555-1566` | Three report stores (legacy Report, reports-v2, dating reports): no single queue. |
| Events management | Exists | `handlers/admin.ts:29-80` (publish, reject, cancel, hide, feature); console `events:delete` | Venues, organizers, categories, sources/imports also present. |
| Content management | Exists | posts/comments/communities/stories/messages via moderation; categories; announcements | No CMS for static/legal pages (code-managed). |
| Subscription management | Exists | `src/lib/admin/billing.ts` `subscriptions`, `plans`; `users:revoke-subscription`; `handlers/admin.ts` `subscriptions` | Dating Stripe subscriptions: read via Stripe data; no admin cancel for dating plans found. |
| Transactions | Exists | `billing.ts` `purchases`, `recentCharges`, `revenue`, `refund`; `handlers/admin.ts` `payments`, `payouts` | Refund is audited and in `SECURITY_ACTIONS`. No step-up for refunds. |
| Notifications (to users) | Partial | Site banner/announcements `src/lib/admin/platform.ts:49-70`, `/api/banner` | No targeted or broadcast in-app/email notification tool. Incidents exist (`platform.ts:79-103`). |
| Configuration | Exists | Feature flags `platform.ts:16-47`; settings `handlers/admin.ts` `config` + `src/lib/discovery/admin-config.ts`; integrations status `platform.ts:105` | Secrets are not editable from the console (good). |
| Admin accounts | Partial | `users.staff()` (`users.ts:122-136`), role change `users:role` | No invite flow, no MFA enforcement, any admin can create admins. |
| Roles and permissions | Missing | Single `ADMIN` role (`prisma/schema.prisma:12`) | No least privilege (support/moderator/billing/owner). SEC-007. |
| Audit logs | Exists | `src/lib/admin/compliance.ts` (`auditLog`, security view); `core.ts:16-20` `writeAudit` with `via` (console/Slack); dating `moderation_actions`, `audit_events` | Writes after commit in console services (SEC-012). Dating audit not visible in the main console. No export/retention policy. |
| Support tools | Exists | `src/lib/admin/support.ts` tickets (list/update), public `/api/contact` | No impersonation (good); no data export/erasure tooling for DSARs (SEC-003). |

### Spec 9.3 admin security checklist

| Check | Result |
|---|---|
| Server-side authorization | Yes, all admin routes (see above). |
| Role-based permissions / least privilege | No — single role. |
| Session handling | Same 7-day user session; host-only cookie so admin host needs its own login; no MFA, no shorter admin TTL, no step-up. |
| CSRF | Origin + Sec-Fetch-Site on every POST (`src/lib/security.ts:104-127`). |
| Sensitive data masking | Not implemented (emails, IPs in tickets shown in full). |
| Admin audit logs | Present for every console/v2/legacy/dating mutation sampled; self-demotion/suspension blocked (`core.ts:22-24`, `route.ts:1138-1143`). |

## UX notes

- Four admin APIs and two databases make the console feel like several products; the console aliases legacy paths (`routes.ts`: reports, matches, payments, transactions, content). Consolidating report queues and user views (main + dating) would cut admin time per case.
- Destructive actions: delete uses a typed `DELETE` confirm and a reason field; other actions (suspend, role change, refund, flag delete) take an optional reason only. Recommend required reasons and a consequence summary for role/refund/suspend (spec 9.2).
- "Delete" usually fails with 409 for real users; the UI should explain the alternative (suspend / anonymize) up front.
- No bulk moderation, no saved filters, no CSV export for audit or user lists.
- Slack `/mdp` mirrors console actions with the same services and audit (`via=slack`); link codes are single-use and bound to an active ADMIN (`src/lib/slack-identity.ts:25-50`).
