# Slack: alerts and the `/mdp` admin console

Slack is the single point of contact for Meet-Date-Party, as for Remote AI Platform (`/rap`): every alert lands in
a channel, and what the admin console (admin.meet-date-party.com) can do can also be done with `/mdp`. The bot is
the existing **MDP Alerts** app (A0CPRADRYR2, workspace T0CPJ1102K0); its manifest is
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
| Daily KPI digest: users, sign-ups, verified, subscriptions, payments, review queues | 07:05 | `#kpis` |
| Weekly SEO report: sitemap files per section, upcoming events, venues, IndexNow | Mondays 07:30 | `#seo` |
| Usage check: database size, server disk, SerpApi searches at 70 % / 90 % (once per level per month) | every run | `#costs` |

Deploys: on boot (`src/instrumentation.ts`) the app compares `RENDER_GIT_COMMIT` with `PlatformSetting
ops.deploy.sha` and posts to `#deploys` once when it changed. `GET /api/version` returns the running SHA.

## Channel map

| Channel | Setting | What arrives |
| --- | --- | --- |
| `#alerts-critical` | `SLACK_CHANNEL_ALERTS_CRITICAL` | Health, 5xx bursts; fallback for `#security`, `#costs` |
| `#alerts-errors` | `SLACK_CHANNEL_ALERTS_ERRORS` | Server errors (grouped), refresh job failures (buttons); fallback for `#job-imports` |
| `#deploys` | `SLACK_CHANNEL_DEPLOYS` | New git SHA live (once per deploy) |
| `#job-imports` | `SLACK_CHANNEL_JOB_IMPORTS` | Import failures (buttons), daily import digest |
| `#signups` | `SLACK_CHANNEL_SIGNUPS` | Each new account (username + email domain only), verification failures; fallback for `#payments`, `#kpis` |
| `#payments` | `SLACK_CHANNEL_PAYMENTS` | Payment webhook outcomes, refunds issued from Slack |
| `#moderation` | `SLACK_CHANNEL_MODERATION` | Reports, review queue, venue claims |
| `#kpis` | `SLACK_CHANNEL_KPIS` | Daily KPI digest; fallback for `#seo` |
| `#security` | `SLACK_CHANNEL_SECURITY` | Role changes, suspensions/session revocations, flag changes, Slack links, refused `/mdp` users |
| `#seo` | `SLACK_CHANNEL_SEO` | Weekly SEO report |
| `#costs` | `SLACK_CHANNEL_COSTS` | Usage at 70 % / 90 % of its limit |

A channel whose own id is unset posts to its fallback, then to `SLACK_CHANNEL_DEFAULT` (`#mdp-alerts`).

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
`SLACK_CONFIRM_MINUTES` (10), `SLACK_KPI_DIGEST_ENABLED` (true), `DB_STORAGE_LIMIT_MB` (10240), `STRIPE_SECRET_KEY` (billing commands).
