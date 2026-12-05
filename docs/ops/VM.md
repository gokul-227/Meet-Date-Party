# MDP on the shared Oracle VM

Since 2026-12-05 production Meet-Date-Party runs on the Oracle A1 VM that also hosts Remote AI Platform (RAP).
Before that it ran on Render free (service `srv-dc9fmkc0916s73aqf3h0`, **suspended** on 2026-12-05; delete it once the owner confirms). **RAP has real users and comes first.** MDP is a guest on this VM. It never
touches RAP's containers, Caddy, Postgres, firewall or compose files, and its caps make sure it cannot starve RAP.

## Layout

| Item | Value |
|---|---|
| VM | `opc@VM_HOST_REDACTED`, key `~/.ssh/oci_rap`. aarch64, 4 OCPU, 22 GB RAM |
| Directory | `/opt/mdp` (owned by `opc`, mode 700) |
| Compose project | `mdp`. File `/opt/mdp/docker-compose.yml` is a copy of `docker-compose.vm.yml` in this repo |
| Containers | `mdp-app-1` (Next.js plus the private dating Fastify on 127.0.0.1:3089, serves requests only), `mdp-worker-1` (job worker), `mdp-db-1` (Postgres 17 + PostGIS 3.5), `mdp-redis-1` (job queue), `mdp-backup-1` (backups) and `mdp-cloudflared-1` |
| Network | `mdp_net`, its own bridge. It is not attached to `rap-prod_*` or `rap-ops_*` |
| Host ports | **none** |
| Ingress | Cloudflare Tunnel `mdp-vm` (`a18f9def-ee53-468d-bec8-a7fdd97694f8`), remotely managed. Hostnames `meet-date-party.com`, `www`, `admin` and `vm` (test host) map to `http://app:3100` |
| DNS | apex, www and admin are proxied CNAMEs to `a18f9def-….cfargotunnel.com`. `vm` is a test host on the same target |
| Databases | **On the VM since 2026-12-05**: `mdp-db-1` (`imresamu/postgis:17-3.5`), data in `/opt/mdp/pgdata`, databases `mdp` and `dating`, owned by role `mdp`. Passwords are in `/opt/mdp/db.env` (600) and `.local/mdp-db-*password`. The compose `environment` section overrides the Neon URLs that are still in `.env` |
| Neon | **Read-only fallback** (`default_transaction_read_only=on` on `neondb` and `dating`). **Delete the Neon project on or after 2026-12-19** if nothing has needed it |
| Media | B2 / S3 (`MEDIA_DRIVER=s3`), unchanged |
| Secrets | `/opt/mdp/.env` (app) and `/opt/mdp/tunnel.env` (`TUNNEL_TOKEN`), both chmod 600 and owned by opc. Written by `ops/vm/write-env.sh` from the Render/Infisical `prod /render` key set. `APP_URL=https://meet-date-party.com`, `ADMIN_HOST=admin.meet-date-party.com` |
| Errors | Sentry (unchanged DSNs). It was kept instead of RAP's GlitchTip because it adds zero load to the VM and needs no change to RAP's ops stack |

## Caps (docker-compose.vm.yml)

| | app | worker | db | redis | backup | cloudflared |
|---|---|---|---|---|---|---|
| cpus | 1.0 | 0.5 | 1.0 | 0.25 | 0.5 | 0.25 |
| memory, no swap | 1024m | 512m | 1536m | 96m (maxmemory 64mb, noeviction) | 256m | 128m |
| cpu_shares (RAP: 1024) | 256 | 128 | 256 | 256 | 128 | 256 |
| pids_limit | 256 | 128 | 200 | 32 | 64 | 64 |
| Node heap | 768 MB | 384 MB | – | – | – | – |

All of them: blkio weight 100, `oom_score_adj` 500 (the kernel kills MDP before RAP), restart unless-stopped,
`no-new-privileges`. The memory caps total about 3.5 GB; actual use is about 0.9 GB.
Postgres tuning for its 1.5 GB cap: shared_buffers 384MB, effective_cache_size 1GB, work_mem 8MB,
maintenance_work_mem 96MB, max_connections 60, no parallel query workers, max_wal_size 1GB.

Logs rotate at 10 MB × 3 files. Both containers set `no-new-privileges`.

## Jobs (Redis + worker)

The Cloudflare Worker `mdp-job-cron` still calls `POST /api/jobs/run` every 2 hours. With `JOBS_MODE=queue` and
`REDIS_URL` set, the route only claims the run slot and pushes the run id onto the Redis list `mdp:jobs:refresh`
(the response is `202 {"status":"queued"}`). `mdp-worker-1` (`npm run job-worker`, `scripts/job-worker.ts`) pops the
id and runs the cleanup, imports, IndexNow and scheduled digests, and also ticks `maybeSendDigest` hourly. The web
container only serves requests. If Redis is unreachable, the route falls back to running the job in-process.

## Backups (like RAP)

`mdp-backup-1` (`ops/vm/backup/`, image `mdp-backup:1`) runs its own loop. It does not use the VM crontab, which RAP
shares.
- Nightly at 02:30 UTC: `pg_dump -Fc` of `mdp` and `dating`, GPG AES-256 with `BACKUP_PASSPHRASE`, uploaded to
  `b2:mdp-media-prod-7k3q/backups/YYYY/MM/DD/`. Dumps older than 35 days are pruned.
- Sundays at 04:30 UTC: a restore test downloads the latest dump, restores it into a scratch DB `restore_test`,
  checks the table and row counts, and drops the scratch DB.
- Results go to Slack: success to `SLACK_CHANNEL_DEFAULT`, failure to `SLACK_CHANNEL_ALERTS_CRITICAL`.
- Manual runs: `docker exec mdp-backup-1 /bin/sh /usr/local/bin/backup.sh backup|restore`.
- The passphrase is in `/opt/mdp/backup.env` and `.local/mdp-backup-passphrase`. **Store it in Infisical `prod /`
  as `MDP_BACKUP_PASSPHRASE`.** Without it the backups cannot be decrypted.
- Restore by hand: `rclone copyto b2:…/x.dump.gpg x.gpg`, then `gpg -d x.gpg > x.dump`, then
  `pg_restore -d mdp --no-owner --role=mdp x.dump`.

## Migration from Neon (2026-12-05)

`ops/vm/migrate-from-neon.sh freeze|copy|verify|unfreeze` ran on the VM. The write freeze lasted about 3.5 minutes
(09:54:48–09:58:19 UTC). `verify` found all 90 tables equal (298,691 rows). Neon needed two workarounds: its
per-column `SET (pg_attver=…)` options are stripped, and the `spatial_ref_sys` data is skipped because the PostGIS
extension already provides it.

## Deploy

Default: push to main; GitHub Actions deploys after CI (docs/ops/SECRETS.md §3). The manual path below is the fallback and is still needed for compose-file changes.

```sh
ops/vm/deploy.sh            # builds origin/main in a clean worktree, linux/arm64, ON THE WORKSTATION
```

What the script does:

1. `docker buildx build --platform linux/arm64` locally, tagged with the 12-character git SHA. **Never build on the VM.**
2. `docker save | gzip | ssh 'gunzip | nice -n 19 ionice -c3 docker load'`. No registry is needed.
3. Copies `docker-compose.vm.yml` to `/opt/mdp/docker-compose.yml`, writes `tag.env`, and runs
   `docker compose -p mdp up -d`. Only the mdp project is touched.
4. Waits for the healthcheck, checks the public `/api/health`, and prunes old MDP images (it keeps the newest 3).

Boot notes: `scripts/run-app.mjs` runs `prisma migrate deploy` only when `_prisma_migrations` is behind. It then runs
the dating module's migration and starts the dating server once the web server answers.

Secrets change: edit Infisical `prod /render`, export it to a local 600 file, then run
`ops/vm/write-env.sh <file> .local/cf-tunnel-run-token` and `MDP_TAG=$(ssh … cat /opt/mdp/tag.env | cut -d= -f2) ops/vm/deploy.sh --no-build`.

GitHub Actions is deliberately **not** enabled; the owner will turn on CI deploys last.

## Rollback

| Situation | Command |
|---|---|
| A bad release | `ops/vm/rollback.sh image <previous-tag>` (tags are listed in `/opt/mdp/deploy-history.log`) |
| The VM or tunnel is down | Render is **suspended** and runs on Neon, which is now read-only and stale. A Render fallback therefore needs: resume the service, `migrate-from-neon.sh unfreeze`, and `ops/vm/rollback.sh render`. Writes made since the migration would be lost. Prefer fixing the VM |
| The VM DB is broken | Restore the latest B2 backup (see Backups) |
| Back to the VM | `ops/vm/rollback.sh tunnel` |
| Stop MDP entirely (RAP keeps running) | `ssh … 'cd /opt/mdp && docker compose -p mdp --env-file tag.env down'` |

## Health checks

```sh
ssh -i ~/.ssh/oci_rap opc@VM_HOST_REDACTED 'uptime; free -m; docker stats --no-stream | grep -E "mdp|rap-prod"'
curl -s https://meet-date-party.com/api/health        # {"status":"ok","db":"ok"}
curl -s -o /dev/null -w '%{time_starttransfer}\n' https://remoteaiplatform.com/   # RAP must not regress
```

If RAP ever slows down because of MDP, stop MDP first (`docker compose -p mdp stop`) and investigate afterwards.

## Cloudflare credentials used

- `CLOUDFLARE_ZONE_API_TOKEN` (zone DNS) is used by `ops/vm/dns.sh`.
- API token `mdp-vm-tunnel-edit` was deleted on 2026-12-05 (setup only). The tunnel run token is in
  `.local/cf-tunnel-run-token` and `/opt/mdp/tunnel.env`.
- `CLOUDFLARE_AI_API_TOKEN` (`mdp-workers-ai-covers`, Workers AI only) is in `/opt/mdp/.env`.

## CI deploy key

- `opc`'s `authorized_keys` has a second key, `mdp-ci-deploy`, restricted to `command="/opt/mdp/deploy-from-ci.sh",restrict`
  (no shell, pty or forwarding). RAP's `rap-deploy-*` key is untouched; a backup of the file before the change is
  `~/.ssh/authorized_keys.bak-mdp-ci`. To revoke CI deploys, delete the `mdp-ci-deploy` line.
- The script only pulls `ghcr.io/gokul-227/meet-date-party:<sha12>`, retags it `meet-date-party:<sha12>`, writes `tag.env`,
  restarts app + worker, waits for health and keeps the 3 newest tags. It does not update `docker-compose.yml`; changes to
  `docker-compose.vm.yml` still need `ops/vm/deploy.sh` (or an scp of that file).
