# Slack: alerts and the `/mdp` admin console

Slack is the single point of contact for Meet-Date-Party, as for Remote AI Platform (`/rap`): every alert lands in
a channel, and what the admin console (admin.meet-date-party.com) can do can also be done with `/mdp`. The bot is
the existing **MDP Alerts** app; its manifest is
[`ops/slack/manifest.yaml`](../../ops/slack/manifest.yaml).

## How `/mdp` works

1. Slack posts the command to `POST /api/slack/commands` and button clicks to `POST /api/slack/interactions`. Both
   verify `X-Slack-Signature` with `SLACK_SIGNING_SECRET` and refuse timestamps more than 5 minutes off (replays).
   While the secret is unset every request is refused (401).
2. The Slack user is mapped to an `ADMIN` account through the `SlackIdentity` table. A row is only created by
   redeeming a one-time code generated in the console (**Platform › Integrations › Slack (/mdp)**,
   `POST /api/slack/link`; valid `SLACK_LINK_CODE_MINUTES` (15), single use, stored as a SHA-256 hash).
   Unlinked, suspended, demoted or other-workspace users get "Not authorised", and `#security` is told.
3. Quick answers (help, link, whoami, confirmation prompts, usage errors) come back inside Slack's 3 seconds. Real
   work runs in the background in the web process and the answer is posted to the command's `response_url`.
4. Commands act as the linked admin on the same tables and rules as the console (`src/lib/slack-commands.ts`) and
   write the same audit rows (`admin.*`, detail ending "(via slack)"). Every run also writes a `slack.command`
   audit row with the outcome (ok / refused / error).
5. Destructive or monetary commands ("yes" under Confirm) first answer with a **Confirm / Cancel** Block Kit prompt.
   The button carries a token signed with the signing secret, bound to the Slack user who asked and valid for
   `SLACK_CONFIRM_MINUTES` (10); nobody else can confirm it. Confirming replaces the prompt with the result.
6. `<id|email>` takes a user id, exact email or username. `[reason]` is free text recorded in the audit trail
   (default "Slack /mdp"). Quote arguments that contain spaces.

`/mdp help` lists the modules, `/mdp help <module>` shows a module's commands. `/mdp link <code>`, `/mdp whoami`
and `/mdp unlink` manage the link.

## Command reference

This table matches `src/lib/slack-commands.ts`. `tests/slack-commands.test.ts` fails if a command is missing here.

| Command | What it does | Confirm | Aliases |
| --- | --- | --- | --- |
| `/mdp announce create <text>` | Show a banner to every visitor | yes | `broadcast` |
| `/mdp announce end` | Take the banner down |  |  |
| `/mdp announce list` | The site banner currently shown |  | `announce` |
| `/mdp audit [action prefix]` | Audit log |  | `audit log` |
| `/mdp billing plans` | Stripe prices and creator membership tiers |  | `billing prices` |
| `/mdp billing refund <charge or payment_intent id> [amount cents] [reason]` | Refund through Stripe (live) | yes |  |
| `/mdp billing revenue` | Revenue: Stripe charges in the last 30 days, MDP payments |  | `revenue` |
| `/mdp billing subs [status]` | Stripe subscriptions, plus MDP creator subscriptions |  | `billing subscriptions` |
| `/mdp communities hide <community id>` | Hide (remove) a community |  |  |
| `/mdp communities search <query>` | Find communities (removed ones included) |  | `communities` |
| `/mdp communities unhide <community id>` | Restore a hidden community |  |  |
| `/mdp deploy status` | Live git SHA (/api/version) and when it was deployed; read-only |  | `deploy` |
| `/mdp events delete <event id>` | Delete an event | yes |  |
| `/mdp events hide <event id>` | Hide an event from listings and search |  |  |
| `/mdp events search <query>` | Find events (hidden ones included) |  |  |
| `/mdp events unhide <event id>` | Show a hidden event |  |  |
| `/mdp flags list` | Feature flags (boolean platform settings) |  | `flags` |
| `/mdp flags set <name> <on\|off\|default> [reason]` | Override a feature flag | yes |  |
| `/mdp imports failures` | Failed import runs (last 7 days) |  |  |
| `/mdp imports runs [status]` | Latest import runs |  | `imports` |
| `/mdp jobs run` | Start the refresh job now (Retry) |  | `jobs retry` |
| `/mdp jobs status` | Refresh job (cleanup + import slice) runs |  | `jobs` |
| `/mdp kpis` | KPI digest now (users, sign-ups, subscriptions, payments, review queues) |  |  |
| `/mdp reports dismiss <id> [note]` | Dismiss a report |  |  |
| `/mdp reports history` | Decided reports |  |  |
| `/mdp reports queue` | Open moderation reports |  | `moderation queue`, `reports` |
| `/mdp reports resolve <id> <NONE\|REMOVE_CONTENT\|SUSPEND_USER> [note]` | Resolve a report (same rules as the console) | yes | `moderation resolve` |
| `/mdp security` | Security events: role changes, sign-outs, suspensions, Slack links and refusals |  |  |
| `/mdp seo` | Sitemap counts and IndexNow status |  | `seo status` |
| `/mdp sources list` | Data sources, schedule and state |  | `sources` |
| `/mdp sources pause <key> [reason]` | Stop scheduling a source |  |  |
| `/mdp sources resume <key> [reason]` | Resume a source |  |  |
| `/mdp sources run <key> [reason]` | Run an import now |  |  |
| `/mdp stats` | Platform totals (console dashboard) |  | `overview` |
| `/mdp status` | Database, last refresh job, deploy SHA, uptime |  | `health` |
| `/mdp usage` | Usage: database size, server disk, SerpApi searches |  |  |
| `/mdp users delete <id\|email>` | Permanently delete an account | yes |  |
| `/mdp users find <email or name>` | Search accounts |  |  |
| `/mdp users role <id\|email> <SUBSCRIBER\|CREATOR\|ADMIN> [reason]` | Change account role | yes |  |
| `/mdp users signout <id\|email> [reason]` | Revoke every session | yes |  |
| `/mdp users suspend <id\|email> [reason]` | Suspend and sign out | yes |  |
| `/mdp users suspended` | Suspended accounts |  |  |
| `/mdp users unsuspend <id\|email> [reason]` | Reactivate an account |  |  |
| `/mdp users view <id\|email\|username>` | One account |  |  |
| `/mdp venues hide <venue id>` | Hide a venue |  |  |
| `/mdp venues search <query>` | Find venues (hidden ones included) |  | `venues` |
| `/mdp venues unhide <venue id>` | Show a hidden venue |  |  |

Console sections and their commands: Dashboard (`status`, `stats`, `kpis`, `deploy status`); Users (`users`);
Trust & safety (`reports`, `users suspended`); Discovery (`events`, `venues`, `communities`); Data (`sources`,
`imports`, `jobs`); Creators/billing (`billing`, Stripe live: RAP's account, so refunds always confirm); Platform
(`flags` = boolean Configuration settings, `announce` = the site banner, `seo`, `usage`, `audit`, `security`).

## Interactive alerts

Alerts can carry buttons. `/api/slack/interactions` handles them with the same identity and confirm rules as `/mdp`:

| Alert | Channel | Buttons |
| --- | --- | --- |
| Data import failing | `#job-imports` | Run now · Pause source · Acknowledge |
| Refresh job failed / partial | `#alerts-errors` | Retry (`jobs run`) · Acknowledge |

Failure alerts are grouped: a failing import posts **once per source per hour** with the reason; a failing refresh
job posts once per hour. There is no Redis, so the grouping key is an atomic counter in the `RateLimit` table,
shared by every process. Every failure is still in the console and in the **daily import digest**.

**Acknowledge** posts "Acknowledged by @user" in the channel and writes `slack.alert.ack` to the audit log. A
button that maps to a confirm-type command asks for confirmation first. To add buttons in code:
`post(channel, text, fields, { buttons: alertButtons([["Label", "<mdp command>"]]) })` (`src/lib/slack.ts`).

## Scheduled reports (no extra scheduler)

Reports add no scheduler of their own: the existing 2-hourly refresh job (`POST /api/jobs/run` from the Cloudflare Worker)
calls `runScheduledReports()` at the end of every run (`src/lib/slack-ops.ts`). Each report is claimed once per
UTC day in the `RateLimit` table, so the first run after the time posts it:

| Report | When (UTC, first job run after) | Channel |
| --- | --- | --- |
| Daily import digest: runs by status, saved per source, failures + last reason | 07:00 | `#job-imports` |
| Daily KPI digest: users, sign-ups, verified, subscriptions, payments, review queues, support requests, reports opened (feedback and inquiries: "none recorded") | 07:05 | `#kpis` |
| Weekly digest: users, sign-ups, verified, reports opened/closed, support requests, events added | Mondays 07:10 | `#kpis` |
| Member milestone (every `slack.userMilestoneStep` members) | 07:05 | `#kpis` |
| Waiting jobs and open-report backlog (once a day each, over the threshold) | every run | `#alerts-critical`, `#moderation` |
| Weekly SEO report: sitemap files per section, upcoming events, venues, IndexNow | Mondays 07:30 | `#seo` |
| Usage check: database size, server disk, SerpApi searches at `slack.costWarnPercent` (70 %) / 90 % (once per level per month) | every run | `#costs` |

Deploys: on boot (`src/instrumentation.ts`) the app compares `RENDER_GIT_COMMIT` with `PlatformSetting
ops.deploy.sha` and posts to `#deploys` once when it changed. `GET /api/version` returns the running SHA.

## Channel map

The portfolio uses one Slack workspace with six shared channels. Point the existing settings at them (channel
ids in Infisical; names only here):

| Portfolio channel | Settings to set to its id | What arrives |
| --- | --- | --- |
| `#portfolio-incidents` | `SLACK_CHANNEL_ALERTS_CRITICAL`, `SLACK_CHANNEL_ALERTS_ERRORS`, `SLACK_CHANNEL_JOB_IMPORTS`, `SLACK_CHANNEL_COSTS` | Incidents, 5xx (grouped) and 5xx bursts, Sentry, refresh and import failures (buttons), import digest, waiting jobs, AI cover failures, sign-in email failures, free-tier usage, health (cron worker), backup and restore results |
| `#portfolio-deployments` | `SLACK_CHANNEL_DEPLOYS` | New SHA live, CI deploy result, deploy failure and rollback (`ops/deploy/deploy.sh`) |
| `#portfolio-security` | `SLACK_CHANNEL_SECURITY` | Role, suspension, session, deletion and flag changes, Slack links and refused `/mdp` users, failed sign-in bursts, staff sign-in from a new device, Slack alert setting changes |
| `#portfolio-growth` | `SLACK_CHANNEL_SIGNUPS`, `SLACK_CHANNEL_KPIS`, `SLACK_CHANNEL_SEO`, `SLACK_CHANNEL_PAYMENTS` | Sign-up spikes (never single sign-ups), verification failures, daily and weekly digests, member milestones, SEO report, payments (quiet while billing is off) |
| `#portfolio-support` | `SLACK_CHANNEL_SUPPORT` | New support request: its id and the queue link |
| `#mdp-moderation` | `SLACK_CHANNEL_MODERATION` | Reports (app and dating), review queue, creator verification, blocks, open-report backlog |

A channel whose own id is unset posts to its fallback, then to `SLACK_CHANNEL_DEFAULT`.

## Events, privacy and staff control

Every alert names an event in `src/lib/slack-events.ts` (channel, severity, label, threshold). The type checker
refuses a `post()`/`notify()` without a registered event, and `tests/slack-events.test.ts` checks the registry.
Messages are Block Kit: the text, then a context line with the severity and the event name. Values are escaped.

- **Privacy.** Members are never named in Slack: member ids, counts and categories only (staff appear as
  `@username`). Moderation notices carry the report or item id, its category and the queue link only: never
  the reason, message text, names, photos, profile text or locations. Dating reports (the private dating
  service) post the same way from `modules/dating/src/server/ops-slack.ts`. Support requests post their id and
  the queue link, never the subject, message, name or email. Event titles and venue claims post the type, the
  item id and the link.
- **Staff control.** Admin console → Configuration: *Slack alerts switched off* (`slack.eventsOff`, one event
  name per line, unknown names refused) and the thresholds `slack.authFailureBurst` (20 failed codes in 10
  minutes), `slack.signupSpikePerHour` (20), `slack.userMilestoneStep` (100), `slack.errorBurst` (25 server
  errors in 10 minutes), `slack.aiFailureBurst` (5), `slack.queueBacklog` (5), `slack.costWarnPercent` (70),
  `slack.reportBacklog` (25). Each change is validated, written to the audit log (`admin.config.set`), applied
  at once and announced in `#portfolio-security`. Elsewhere the policies are re-read every 60 seconds.
- **Kill switch and dry run.** `SLACK_OPS_ENABLED=false` stops every post, `/mdp` reply, shell alert
  (`ops/slack-notify.sh`, `ops/vm/backup/backup.sh`), the dating report notice, the CI deploy notice (repository
  variable `SLACK_OPS_ENABLED`) and the cron worker (binding `SLACK_OPS_ENABLED`). `SLACK_DRY_RUN=true` builds
  the message and logs it without sending.
- **Delivery.** Network errors, 5xx and 429s with `Retry-After` of 30 s or less are retried twice with backoff
  (`SLACK_RETRY_BASE_MS`, 500). Every outcome (`sent`, `rejected`, `failed`, `off`, `suppressed`, `dry_run`,
  `deduplicated`, `rate_limited`, `unconfigured`) is logged as JSON (`slack delivery`) with the event and channel.
- **Billing.** Payment alerts stay quiet until `BILLING_ENABLED=true` (billing is off in production).
- **Staff devices.** A staff sign-in from a browser not seen before posts once. The first device is recorded
  quietly. Devices are kept in the audit log (`staff.device`) as a hash of the user and the browser string without
  version numbers, plus a label such as "Chrome on macOS". No IP is stored.
- **Digests.** Daily (07:05 UTC) and weekly (Mondays 07:10 UTC) digests count real rows; zero is shown as zero,
  and what the product does not collect (business inquiries) says "none recorded". Milestones post once per
  multiple of the step.

## Setup

### 1. Slack app (owner, once)

1. api.slack.com/apps → **MDP Alerts** → **App Manifest** → paste `ops/slack/manifest.yaml` → Save. This adds the
   `/mdp` command, interactivity and the `commands` and `chat:write.public` scopes.
2. Reinstall the app to the workspace when Slack asks. If Slack issues a new bot token, update `SLACK_BOT_TOKEN`
   in Infisical (rendered to `/opt/mdp/.env` on the VM) and in `.env.production.local`.
3. **Basic Information → Signing Secret** → `SLACK_SIGNING_SECRET` in Infisical (and `.env.production.local`).
4. Channel ids → `SLACK_CHANNEL_*` in Infisical (add keys, never replace the list).

### 2. Each admin

Console → Platform › Integrations → **Generate link code** → in Slack run `/mdp link ABCD-EFGH`. Check with
`/mdp whoami`. Unlink in the console or with `/mdp unlink`.

### Settings

`SLACK_SIGNING_SECRET`, `SLACK_BOT_TOKEN`, `SLACK_CHANNEL_*`, `SLACK_LINK_CODE_MINUTES` (15),
`SLACK_CONFIRM_MINUTES` (10), `SLACK_KPI_DIGEST_ENABLED` (true), `SLACK_OPS_ENABLED` (true), `SLACK_DRY_RUN`
(false), `SLACK_RETRY_BASE_MS` (500), `SLACK_DEDUP_SECONDS` (900), `SLACK_MAX_PER_MINUTE` (20), `BILLING_ENABLED` (false), `DB_STORAGE_LIMIT_MB` (10240), `STRIPE_SECRET_KEY` (billing commands).

### Dating report setup

Set a dedicated random DATING_REPORT_SECRET on the web and dating services.
On dating set DATING_REPORT_URL to the web service's /api/ops/dating-report
endpoint over a private network or HTTPS. Keep Slack credentials on the web
service. HTTP 202 acknowledges processing, including suppression. Check web
delivery status for the outcome. The moderation.report switch, rate limits
and deduplication apply to both services.

### Support ticket classification

Daily and weekly digests count tickets with the exact subjects `Feedback` and
`Enterprise inquiry` (case insensitive) separately within total support.
Other subjects count only toward total support. Enterprise inquiries trigger
`growth.inquiry` with a ticket reference. No message content is forwarded.
The exact subject `Critical support` routes to `support.critical`.
