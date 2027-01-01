# Data retention

Owner decision of 25 December 2026. The same periods are stated to members in the Privacy Policy (`/privacy`,
section 5). Change the code, this page and the policy together.

| Data | Kept for | Where it is enforced |
| --- | --- | --- |
| Deleted accounts | 30-day grace period, then purged | `src/lib/account/deletion.ts` (`purgeDueAccounts`), dating `modules/dating/src/server/purge.ts` |
| Safety reports (`Report`, dating `reports`) | 2 years after the report is handled; open reports are kept until handled | `src/lib/retention.ts`, `modules/dating/src/server/retention.ts` |
| Suspensions: the reason shown to the member and their appeal (`Suspension`) | 2 years after the suspension is lifted; kept while it lasts, deleted with the account | `src/lib/retention.ts`, `src/lib/account/deletion.ts` |
| Moderation records (dating `moderation_actions`) | 2 years | `modules/dating/src/server/retention.ts` |
| Staff audit log (`AuditLog` actions `admin.*` and `slack.*`; dating `audit_events` staff decisions: `moderation.*`, `photo.*`, `report.*`, `verification.*` except `verification.request`) | 3 years | both retention modules |
| Security and sign-in log (`AuditLog` actions `account.login.*`, `account.register.*`, `account.oauth_*`, `account.workos_*`, `auth.*`) and one-time sign-in codes (`LoginCode`) | 1 year | `src/lib/retention.ts` |
| Notifications (`Notification`, dating `notifications`) | 6 months | both retention modules |
| Support requests, once closed | 1 year after they were closed (owner decision 2027-01-01) | |
| Messages | until the member or the account deletes them | not swept |

## How it runs

- Main app: `applyRetention()` runs in the clean-up step of the recurring refresh job (`src/lib/jobs/refresh.ts`,
  triggered every 2 hours by the `mdp-job-cron` Cloudflare Worker through `POST /api/jobs/run`, or the
  `mdp-worker` queue). A failure is recorded on the job run and reported like other refresh errors.
- Dating service: `applyRetention()` runs 5 minutes after start and then once a day (`modules/dating/src/server/main.ts`).
  Failures go to the log and Sentry.
- Both delete in batches of 500 rows (at most 200 batches per rule per run, so a large backlog spreads over several
  runs) and only select rows already past their period, so a run is idempotent and safe to interrupt or repeat.
- Indexes on the age columns keep the sweep cheap: Prisma migration `20261225120000_retention_indexes` and dating
  migration `007_retention_indexes.sql` (both additive).

## Not covered (kept as today)

Member action entries in the audit logs (for example `post.save`, `tier.create`, dating `block`, `identity.enroll`),
account deletion records (`account.delete.*`, `account.purge`), payment and payout records (tax and commercial law,
up to 10 years), open support tickets, incidents and import history. No other table is touched by the retention jobs.
