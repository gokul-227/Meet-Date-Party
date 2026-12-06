# Sentry

One Sentry project (`meet-date-party`, EU region `de.sentry.io`) receives errors from every runtime. Alerts go to
Slack through Sentry's Slack integration (configured in Sentry, not in this repo).

## Where it is initialised

| Runtime | File | Notes |
| --- | --- | --- |
| Next.js server (Node) | `sentry.server.config.ts`, loaded by `register()` in `src/instrumentation.ts` | `onRequestError = Sentry.captureRequestError` reports Server Component, route handler and server action errors |
| Next.js edge | `sentry.edge.config.ts`, loaded by `register()` | |
| Browser | `src/instrumentation-client.ts` | Loaded lazily (idle / first error); events tunnelled through our origin |
| Error boundaries | `src/app/error.tsx`, `src/app/global-error.tsx` | Call `captureClientError` (`src/lib/sentry-client.ts`), which hands the error to the lazy SDK for `Sentry.captureException` (CODE-016) |
| Dating Fastify service | `modules/dating/src/server/sentry.ts` (`@sentry/node`) | Tag `service=dating`; 5xx from the Fastify error handler, uncaught exceptions, unhandled rejections, failed purge sweeps |
| Workers | `src/lib/sentry-node.ts`, used by `scripts/worker.ts` and `scripts/job-worker.ts` | Failed jobs carry a `job` tag; Crons check-ins below |

All runtimes are enabled only when `NODE_ENV=production` and a DSN is set, and share `src/lib/sentry-scrub.ts`.

- **Release** = git SHA: `GIT_SHA` (Dockerfile build arg, exported as `ENV` in both the build and runtime stages),
  else `RENDER_GIT_COMMIT`. The browser gets it inlined as `NEXT_PUBLIC_SENTRY_RELEASE` (next.config.ts).
- **Environment** = `production` or `development` (from `NODE_ENV`).
- **Privacy**: `sendDefaultPii: false`; the shared `beforeSend` drops the user, cookies, request bodies and
  `server_name`, and scrubs emails, tokens/API keys, secret query params, message/bio/body text keys and exact
  coordinates (keys like `lat`, `lng`, `location`, and coordinate pairs in strings). The dating service tags only the
  route pattern and method, never the raw URL.
- **Quota (free plan)**: `tracesSampleRate` 0.05 (workers 0), no session replay, no logs.

## Cron monitors (Sentry Crons)

`scripts/job-worker.ts` wraps recurring jobs in `Sentry.withMonitor` (monitors are created on first check-in):

| Monitor slug | Schedule | What |
| --- | --- | --- |
| `refresh-run` | crontab `0 */2 * * *` UTC, margin 30 min, max runtime 60 min | Queued refresh (cleanup, account purge, import slice) from the `mdp-job-cron` Cloudflare Worker. A `FAILED` run is an error check-in; `PARTIAL` is reported as an issue |
| `account-purge` | every 1 hour, margin 30 min | Hourly purge of accounts past the 30-day grace period |

The free plan includes a limited number of cron monitors; if Sentry refuses extra monitors, the check-ins are
dropped and errors are still captured.

## Test event (verify Slack alerts)

Admin-only, admin host only: `POST /api/admin/sentry-test` (`src/app/api/admin/sentry-test/route.ts`). Off the
admin host it is a 404 (proxy and handler); it needs a signed-in `ADMIN` and a same-origin request.

1. Sign in at `https://admin.meet-date-party.com` as an admin.
2. In that tab's devtools console run:
   `await (await fetch("/api/admin/sentry-test", { method: "POST" })).json()`
3. Expect `{ ok: true, eventId, delivered: true, enabled: true }`; the issue "Sentry test error (admin/sentry-test,
   ...)" with tag `sentry_test=admin` appears in Sentry and the alert rule posts it to Slack.

The older ops route `POST /api/ops/sentry-test` (Bearer `JOB_SECRET`) still works for scripted checks.

## Source maps (build-time secrets)

`withSentryConfig` uploads source maps only when `SENTRY_AUTH_TOKEN` is set at build time, then deletes the maps
from the public bundle. Without the token the build succeeds and skips the upload.

| Variable | Kind | Purpose |
| --- | --- | --- |
| `SENTRY_AUTH_TOKEN` | build-time secret (Sentry org auth token, scope `project:releases`/`org:read`) | Upload source maps, create the release |
| `SENTRY_ORG` | build-time (optional, default `meet-date-party`) | Organisation slug |
| `SENTRY_PROJECT` | build-time (optional, default `meet-date-party`) | Project slug |
| `SENTRY_DSN`, `NEXT_PUBLIC_SENTRY_DSN` | runtime (`/opt/mdp/.env`) | Event ingestion |

Keep them in Infisical; never as `--build-arg` or `ENV` (both are stored in the image history).

`ops/vm/deploy.sh` passes whichever of the three are set in its environment as BuildKit secrets:

```sh
infisical run --env=prod -- ops/vm/deploy.sh   # or export SENTRY_AUTH_TOKEN=... in the shell first
# deploy.sh then runs: docker buildx build ... --secret id=sentry_auth_token,env=SENTRY_AUTH_TOKEN \
#   [--secret id=sentry_org,env=SENTRY_ORG] [--secret id=sentry_project,env=SENTRY_PROJECT] ...
```

The Dockerfile mounts them only for the `npm run build` step (`RUN --mount=type=secret,id=sentry_auth_token,required=false ...`,
read from `/run/secrets/*`), so they never land in a layer, and the build skips the upload when they are absent.
deploy.sh prints only whether the upload is on, never the values.

## Sentry -> Slack bridge (free, no Slack integration plan needed)

`POST https://meet-date-party.com/api/webhooks/sentry` (`src/app/api/webhooks/sentry/route.ts`, helpers in
`src/lib/sentry-webhook.ts`) turns Sentry webhooks into Slack posts through the existing MDP sender (`src/lib/slack.ts`,
logical channel `errors`, which falls back to `SLACK_CHANNEL_DEFAULT` = `#mdp-alerts` when
`SLACK_CHANNEL_ALERTS_ERRORS` is unset).

- **Auth**: `Sentry-Hook-Signature` must equal hex HMAC-SHA256 of the raw body keyed with `SENTRY_WEBHOOK_SECRET`
  (timing-safe compare). Missing secret or mismatch -> 401. Own rate-limit bucket `webhook:sentry` (120/min).
- **Resources** (`Sentry-Hook-Resource`): `event_alert`, `issue` (`created`, `resolved`), `metric_alert`,
  `installation`. Anything else -> 200 `{ ignored: true }`.
- **Message**: level emoji, title, culprit, environment, release, event count (issues), Sentry link. Only these
  allowlisted fields are read and scrubbed; user, IP, request bodies and contexts are never forwarded.
- **Dedupe**: the same issue (and action) posts at most once per 10 minutes (in-memory, capped at 1000 keys).

Setup:

1. Sentry -> Settings -> Developer Settings -> **Custom Integrations -> Create New Integration -> Internal Integration**
   (name `MDP Slack bridge`). Webhook URL `https://meet-date-party.com/api/webhooks/sentry`. Enable **Alert Rule
   Action**. Permissions: Issue & Event = Read. Webhooks: tick **issue**. Save.
2. Copy the integration's **Client Secret** into Infisical (prod) as `SENTRY_WEBHOOK_SECRET`, then put it on the VM
   (see below) and restart `app`.
3. Alerts -> Create Alert -> Issues: e.g. "A new issue is created" or "issue changes state from resolved to
   unresolved", filter `environment:production`, action **Send a notification via MDP Slack bridge**. Metric alerts can
   use the same integration as their action.
4. Verify with the admin test event above: the Slack post should appear in `#mdp-alerts`.

Adding the secret to the VM without printing it (values are piped over ssh, never echoed):

```sh
infisical secrets get SENTRY_WEBHOOK_SECRET --env=prod --plain \
  | ssh -i ~/.ssh/oci_rap opc@VM_HOST_REDACTED \
    'umask 077; v=$(cat); grep -v "^SENTRY_WEBHOOK_SECRET=" /opt/mdp/.env > /opt/mdp/.env.new; printf "SENTRY_WEBHOOK_SECRET=%s\n" "$v" >> /opt/mdp/.env.new; mv /opt/mdp/.env.new /opt/mdp/.env; chmod 600 /opt/mdp/.env'
ssh -i ~/.ssh/oci_rap opc@VM_HOST_REDACTED 'cd /opt/mdp && docker compose -p mdp --env-file tag.env --env-file db.env -f docker-compose.yml up -d app'
```

Or include it in the runtime env file passed to `ops/vm/write-env.sh` (which rewrites the whole `/opt/mdp/.env`).

## Live setup (verified 2026-12-06)
- Sentry org/project: `meet-date-party` / `meet-date-party` (free Developer plan). The native Slack app needs the Team plan, so it is NOT used.
- Internal integration **MDP Slack Bridge** (`mdp-slack-bridge-9d4d44`): scope `event:read`, Alert Action on, no webhook resource subscriptions (they duplicated the alert).
- Alert (Monitors → Alerts) **"MDP → Slack #mdp-alerts"** (workflow 1581740, Issue Stream detector): new issue, regression or reappeared → MDP Slack Bridge. Frequency 10 min.
- Delivery lands in **#alerts-errors** (C0CPL8HCJSX) because `SLACK_CHANNEL_ALERTS_ERRORS` is set; unset it to fall back to #mdp-alerts.
- `SENTRY_WEBHOOK_SECRET` is in `/opt/mdp/.env` and the git-ignored `.env.production.local` (source for `ops/vm/write-env.sh`).
- End-to-end test: POST /api/admin/sentry-test on the admin host → issue MEET-DATE-PARTY-2 → both webhooks 200 → message in #alerts-errors.
