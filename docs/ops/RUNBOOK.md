# Meet-Date-Party operations runbook

Production today: one Render free web service (`meet-date-party`, `srv-dc9fmkc0916s73aqf3h0`) at https://meet-date-party.com, Neon Postgres (`DATABASE_URL`, `DATING_DATABASE_URL`), Resend for mail, DNS at Porkbun, Cloudflare Worker `mdp-job-cron` for schedules. Secrets live in Infisical and the git-ignored `.env.production.local`; never print or commit them. The Oracle VM sections further down are the older self-hosting plan, kept for reference.

## A. Health and monitoring

| Check | How |
|---|---|
| Uptime + DB | `curl -s https://meet-date-party.com/api/health` gives `{"status":"ok","db":"ok","ms":..}` (200) or 503 when the DB does not answer `SELECT 1` within 2 s. `/api/health/live` (no DB) and `/api/health/ready` also exist. |
| Worker health ping | `mdp-job-cron` hits `/api/health/live` every 10 minutes (keeps Render free warm, see section F) and `/api/health` (with the DB check) once an hour. It posts to Slack when the hourly check fails twice in a row, so at most once an hour. Slack posting needs the Worker secrets `SLACK_BOT_TOKEN` and `SLACK_CHANNEL`; without them failures only show in the Worker logs. |
| App errors | Every 5xx from `/api/*` and `/api/jobs/*` logs one JSON line `{"level":"error","msg":"api failure","requestId":...,"path":...,"error":...}` and returns the same id in the `x-request-id` header and `requestId` body field. A Slack alert goes to the errors channel (`SLACK_CHANNEL_ALERTS_ERRORS`, falling back to `SLACK_CHANNEL_DEFAULT`), deduplicated per route and error name (`src/lib/ops-log.ts`, `src/lib/slack.ts`). |
| Mail auth | `dig +short TXT _dmarc.meet-date-party.com` (expect `v=DMARC1; p=none; rua=mailto:contact@meet-date-party.com; fo=1`), `dig +short TXT resend._domainkey.meet-date-party.com`, `dig +short TXT send.meet-date-party.com` (SPF for the Resend bounce domain). DMARC aggregate reports arrive at contact@ (forwarded to the owner's Gmail). Raise to `p=quarantine` after two weeks of clean reports. |

## B. Job status (refresh/import job)

```sh
set -a; . ./.env.production.local; set +a
curl -s -H "Authorization: Bearer $JOB_SECRET" "https://meet-date-party.com/api/jobs/status?limit=5" | jq '.runs[] | {status,startedAt,finishedAt,error}'
# Trigger a run now (409 = one is already running):
curl -s -X POST -H "Authorization: Bearer $JOB_SECRET" https://meet-date-party.com/api/jobs/run
```

Each run also posts to Slack on errors ("Refresh job failed"). A run stuck in RUNNING for more than 6 h is treated as stale and the next trigger replaces it. Worker side: Cloudflare dashboard > Workers > `mdp-job-cron` > Logs (or `npx wrangler tail mdp-job-cron` once logged in) shows `job trigger <status>` and `health {...}` lines.

## C. Read logs

- App: `ssh -i ~/.ssh/oci_rap opc@VM_HOST_REDACTED 'docker logs --tail 200 mdp-app-1'` (worker: `mdp-worker-1`). Search by request id (`requestId":"<id>`) from a user report or the `x-request-id` header.
- Cron Worker: Cloudflare dashboard > Workers > mdp-job-cron > Logs.
- Mail: Resend dashboard > Emails (delivery, bounces).
- DB: Postgres in compose project mdp on the VM (docs/ops/VM.md).

## D. Redeploy

- Normal: push to `main`. CI (`Meet-Date-Party checks`) runs, and on success `Deploy (VM)` builds the arm64 image, pushes it to private GHCR, and the forced-command deploy key restarts only app + worker. It polls `/api/version` for the SHA and posts to Slack `#deploys`. Watch: `gh run list -R gokul-227/Meet-Date-Party`.
- Manual re-run: `gh workflow run "Deploy (VM)" -R gokul-227/Meet-Date-Party` (deploys the tip of main).
- Fallback (Actions down): `ops/vm/deploy.sh` builds locally and ships over SSH.
- Roll back: `MDP_TAG=<previous tag> ops/vm/deploy.sh --no-build` (the VM keeps the 3 newest image tags; `cat /opt/mdp/deploy-history.log`), or `git revert` and push.
- Worker code lives in `ops/cloudflare/mdp-job-cron/worker.js`; deploy it with the API call in SECRETS.md §2. Code uploads keep existing secrets, so `JOB_SECRET` stays as it is.

## E. Rotate secrets

Rotate in Infisical (`meet-date-party`, prod `/`) first, then in each consumer, then restart only what is needed (`docker compose -p mdp --env-file tag.env --env-file db.env -f docker-compose.yml up -d --no-deps app worker` in `/opt/mdp`). Never paste values into chat, tickets or logs. Scripts read `.env.production.local` and send values without printing them.

| Secret | Steps |
|---|---|
| `JOB_SECRET` | Generate (`openssl rand -hex 32`). Write it to `/opt/mdp/.env` and restart app + worker, then `PUT /accounts/$CLOUDFLARE_ACCOUNT_ID/workers/scripts/mdp-job-cron/secrets` with `{"name":"JOB_SECRET","text":…,"type":"secret_text"}` using `CLOUDFLARE_WORKERS_API_TOKEN`. Update `.env.production.local` and Infisical. Check that `/api/jobs/status` returns 200 with the new value and 401 with any other. Last rotated 2026-12-05. |
| `RESEND_API_KEY` | Resend > API Keys > create a "Sending access" key for meet-date-party.com, set in `/opt/mdp/.env`, restart, send a test code, then delete the old key. |
| `SLACK_BOT_TOKEN` | Slack app > OAuth > Reinstall/rotate, set in `/opt/mdp/.env`, the GitHub secret `SLACK_BOT_TOKEN` and the Worker if set there. |
| Slack webhooks (`SLACK_WEBHOOK_COSTS`, `SLACK_WEBHOOK_ALERTS_CRITICAL`) | api.slack.com/apps > MDP Alerts > Incoming Webhooks > Add New Webhook for the channel; update `.env.production.local`, Infisical, OCI ONS topic `cost-alerts` (costs) and Uptime Kuma's MDP notification (critical); then delete the old webhook row. |
| Cloudflare API tokens | dash.cloudflare.com > My Profile > API Tokens > row > Roll. Update `.env.production.local`, Infisical and (for `CLOUDFLARE_AI_API_TOKEN`) `/opt/mdp/.env` + restart. Last rolled 2026-12-05. |
| `DATABASE_URL` / `DATING_DATABASE_URL` | Change the role password in the VM Postgres, update `/opt/mdp/.env` and `db.env`, restart, check `/api/health`. |
| OAuth (`GOOGLE_*`, `MICROSOFT_*`) | Create a new client secret in Google Cloud / Entra, set in `/opt/mdp/.env`, restart, test sign-in, then delete the old secret. |
| Stripe (`STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`) | Stripe > Developers > roll key / webhook signing secret, set in `/opt/mdp/.env`, restart, send a test webhook. |
| CI deploy key (`VM_DEPLOY_SSH_KEY`) | `ssh-keygen -t ed25519 -C mdp-ci-deploy -f .local/mdp-ci-deploy`, replace the `mdp-ci-deploy` line in opc's `authorized_keys` (keep the `command="/opt/mdp/deploy-from-ci.sh",restrict` prefix), `gh secret set VM_DEPLOY_SSH_KEY < .local/mdp-ci-deploy`. |
| S3 keys, `INDEXNOW_KEY` | Create the new key, update Infisical, `.env.production.local` and `/opt/mdp/.env`, restart, then revoke the old one. A new IndexNow key also needs its key file served at the site root. |

Render is gone (service deleted, all MDP Render API keys revoked 2026-12-05, `RENDER_API_KEY` removed from env and Infisical).

## F. Render free cold starts

Render free stops the instance after 15 minutes without traffic, and the first request after that waits about 30 to 60 s. The 2-hourly job cron does not keep it warm. The Worker now pings `/api/health/live` every 10 minutes, which keeps it awake. Cost: free. Cloudflare Workers free allows 100k requests/day and 5 cron triggers per account; this uses 144 + 12 invocations a day. Render free gives 750 instance-hours per workspace per month. One service running 24/7 uses about 744 h, so this only stays safe while `meet-date-party` is the only free web service in the workspace. Adding a second free service means removing the `*/10` cron, or the account runs out of hours late in the month and every free service is suspended until the 1st. The 10-minute ping uses `/api/health/live`, which skips the DB, so Neon can still scale to zero between the hourly DB check and the 2-hourly job. Do not point the 10-minute ping at `/api/health`: that would keep Neon compute running 24/7 (about 180 CU-hours a month at 0.25 CU), which is more than the free allowance. Watch Neon > Usage.

## G. Restore (Neon)

- Point-in-time: Neon console > Branches > Restore (free plan keeps a short history window, currently 6 h) or create a branch from a timestamp, check it, then switch `DATABASE_URL` on Render to the branch connection string and redeploy.
- Logical: `pg_dump "$DATABASE_URL" -Fc -f mdp-$(date +%F).dump` for an off-platform copy, and `pg_restore --no-owner -d "$TARGET_URL" mdp-YYYY-MM-DD.dump` to restore it. Run `npx prisma migrate status` against the target before switching traffic.

---

# Legacy: Oracle VM self-hosting plan

Scope: first production deploy to an Oracle Cloud VM, secrets, DNS, approvals, and the restore and rollback drills. Files: `ops/deploy/*`, `ops/backup/*`. GitHub Actions is currently blocked by account billing, so deploys are manual (`ops/deploy/manual-deploy.sh`), like RAP's.

## 0. Isolation rules (non-negotiable)

- MDP runs as its own compose project `mdp-prod` with its own networks (`mdp-prod_internal`, `mdp-prod_edge`), volumes (`mdp-prod_*`) and database containers.
- It never joins `rap-prod_*` networks, never connects to RAP's Postgres and never mounts RAP's volumes. No RAP secret is reused.
- Files live under `/opt/mdp/` (repo copy, `.env`, `backup.env`, `state/`), never under `/opt/rap/`.
- Sharing RAP's VM requires owner approval (gate G1).

## 1. Approval gate checklist

Each item needs explicit owner sign-off before it happens:

- [ ] G1: Host choice. A new Always Free VM, or the existing RAP VM (check free RAM: MDP limits total about 6.5 GB).
- [ ] G2: Infisical MDP project created and populated (section 3).
- [ ] G3: Cloudflare DNS records created by the owner (section 4).
- [ ] G4: Shared VM edge decision (section 5) if on RAP's VM.
- [ ] G5: Offsite backup bucket and GPG recipient chosen. First backup and restore drill passed.
- [ ] G6: `PRODUCTION_SAFETY_APPROVED` stays `false` until age assurance, moderation and consent operations are approved.
- [ ] G7: Payments stay `PAYMENT_MODE=sandbox` (ADR-009) until a separate live-payments approval.
- [ ] G8: UptimeRobot monitors and Slack alerts created (docs/ops/MONITORING.md).
- [ ] G9: Data sources stay disabled until each source's commercial use terms are verified (ADR-007).

## 2. First deploy (Oracle VM)

On the VM, once, as an admin user:

```sh
sudo mkdir -p /opt/mdp/repo /opt/mdp/state /var/backups/mdp
sudo chown -R "$USER" /opt/mdp
# Runtime env from Infisical (never echo it; never commit it):
infisical export --projectId <MDP_PROJECT_ID> --env=prod --path=/runtime --format=dotenv > /opt/mdp/.env
chmod 600 /opt/mdp/.env
```

The Oracle A1 shape is arm64. `postgis/postgis` publishes amd64 only, so on A1 add `SOCIAL_DB_IMAGE=imresamu/postgis:18-3.6` to `/opt/mdp/.env` (a multi-arch build of the same image, PostGIS 3.6). Open 80/443 in the VCN security list only if MDP owns the edge (section 5).

From the workstation:

```sh
VM_HOST=<vm ip> VM_SSH_KEY_FILE=~/.ssh/<mdp key> ops/deploy/manual-deploy.sh
```

This builds `meet-date-party:<sha>` for linux/arm64, streams it to the VM, copies the deploy files, then runs `ops/deploy/deploy.sh <sha>` on the VM. That script starts the DBs, runs `prisma migrate deploy` and the dating migration, recreates `app`, waits for `/api/health/ready`, then recreates `worker` and `caddy`. If any step fails it rolls back to the previous tag automatically. The first deploy has no previous tag, so a failure there just stops.

Then install the backup timer:

```sh
sudo cp /opt/mdp/repo/ops/backup/systemd/mdp-backup.{service,timer} /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now mdp-backup.timer
sudo systemctl start mdp-backup.service && journalctl -u mdp-backup.service -n 20
```

Never run `npm run db:seed` or `dating:seed` in production (the seeds refuse anyway).

## 3. Infisical layout (separate project, names only)

Project `meet-date-party` (separate from RAP's project), environments `dev` and `prod`.

| Path | Variables |
|---|---|
| `/runtime` | `SOCIAL_DB_PASSWORD`, `DATING_DB_PASSWORD`, `APP_URL`, `ADMIN_HOST`, `MDP_PUBLIC_HOST`, `ACME_EMAIL`, `DATA_SOURCE_SECRET`, `WORKER_INTERVAL_SECONDS`, `PAYMENT_WEBHOOK_SECRET`, `MAIL_MODE`, `SMTP_URL`, `MAIL_FROM`, `MEDIA_DRIVER`, `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `STRIPE_SECRET_KEY` (sandbox key), `STRIPE_WEBHOOK_SECRET`, `STRIPE_PLUS_PRICE`, `STRIPE_PREMIUM_PRICE`, `PHOTO_MODERATION_URL`, `PHOTO_MODERATION_TOKEN`, `SOCIAL_DB_IMAGE` (arm64 only) |
| `/backup` | `BACKUP_GPG_RECIPIENT`, `OFFSITE_ENDPOINT`, `OFFSITE_REGION`, `OFFSITE_BUCKET`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` (backup-only key) |
| `/alerts` | `SLACK_WEBHOOK_URL` |

Notes:
- Third-party data source keys (for example Ticketmaster) are **not** environment variables. An admin enters them in Admin > Sources. They are stored AES-256-GCM encrypted with `DATA_SOURCE_SECRET` and never returned (ADR-007). Rotating `DATA_SOURCE_SECRET` means re-entering those keys.
- Generate the DB passwords URL-safe (`openssl rand -hex 24`) because they are embedded in connection URLs.
- `DATA_SOURCE_SECRET`: `openssl rand -base64 32`.

## 4. DNS records (the owner creates these in Cloudflare)

| Type | Name | Value | Proxy |
|---|---|---|---|
| A | `meet-date-party.com` | VM public IPv4 | Proxied |
| CNAME | `www` | `meet-date-party.com` | Proxied (Caddy redirects to the apex) |
| CNAME | `admin` | `meet-date-party.com` | Proxied (consider Cloudflare Access in front later) |

Cloudflare SSL mode: **Full (strict)**. Caddy obtains its own certificates with HTTP-01, so keep port 80 reachable through Cloudflare (or switch to DNS-01 later). Enable "Always use HTTPS". WebSockets must stay enabled (dating realtime).

## 5. Shared VM edge

Only one process can bind 80/443. If MDP gets its own VM, `mdp-prod-caddy` binds 80/443 (default). If MDP shares RAP's VM, RAP's Caddy already owns 80/443. Pick one (owner decision G4):

1. **Recommended:** run MDP's Caddy on alternate ports (`MDP_HTTP_PORT=8080`, `MDP_HTTPS_PORT=8443` in `/opt/mdp/.env`), and add to RAP's Caddyfile a site block that reverse-proxies the MDP hostnames to `127.0.0.1:8443` (with TLS to the upstream). This is a change to RAP's deployment, so it needs its own approval and is made in the RAP repo, not here.
2. Use a separate VM for MDP (no RAP change).

Never attach RAP's Caddy to `mdp-prod_edge` or MDP's app to `rap-prod_edge`.

## 6. Routine deploy

```sh
VM_HOST=<vm ip> ops/deploy/manual-deploy.sh
```

Health gate plus automatic rollback, as in section 2. History: `/opt/mdp/state/deploy-history.log`.

## 7. Rollback drill (quarterly, and after the first two deploys)

```sh
ssh <vm>
cat /opt/mdp/state/current-tag /opt/mdp/state/previous-tag
/opt/mdp/repo/ops/deploy/rollback.sh          # back to the previous tag
curl -fsS https://meet-date-party.com/api/health/ready
/opt/mdp/repo/ops/deploy/rollback.sh <newer tag>   # roll forward again
```

Rollback switches only the image. Migrations are additive and are not reverted, so the previous image runs against the newer schema. A release that needs a destructive migration must ship in two steps (expand, then contract) so rollback stays possible. Keep the last 3 image tags on the VM (`docker image ls meet-date-party`) and prune older ones.

## 8. Restore drill (monthly, and before every risky migration)

```sh
sudo systemctl start mdp-backup.service
ls -t /var/backups/mdp/ | head -3
sudo COMPOSE_PROJECT=mdp-prod /opt/mdp/repo/ops/backup/restore.sh /var/backups/mdp/<archive>   # target=drill
```

The drill restores into `social_restore_drill` and `dating_restore_drill`, prints user counts, the PostGIS version, the dating table count and media entry counts, then tells you how to drop the drill databases. Record the date, archive name and counts in `docs/ops/restore-drills.md`. For an offsite drill, first download the archive and its `.sha256` from the bucket.

A real restore (`--target prod --yes`) requires `docker compose -p mdp-prod stop app worker` first, overwrites both databases and both media volumes, then you start app and worker and check readiness. Only do this on owner instruction.

## 9. Local and staging

`compose.yaml` at the repo root is a fresh staging stack (PostGIS social-db, dating-db, app, worker) for a disposable environment. It never imports the workstation databases.
