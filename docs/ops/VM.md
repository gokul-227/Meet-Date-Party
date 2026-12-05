# MDP on the shared Oracle VM

Since 2026-12-05 production Meet-Date-Party runs on the Oracle A1 VM that also hosts Remote AI Platform (RAP).
Before that it ran on Render free. **RAP has real users and comes first.** MDP is a guest on this VM. It never
touches RAP's containers, Caddy, Postgres, firewall or compose files, and its caps make sure it cannot starve RAP.

## Layout

| Item | Value |
|---|---|
| VM | `opc@VM_HOST_REDACTED`, key `~/.ssh/oci_rap`. aarch64, 4 OCPU, 22 GB RAM |
| Directory | `/opt/mdp` (owned by `opc`, mode 700) |
| Compose project | `mdp`. File `/opt/mdp/docker-compose.yml` is a copy of `docker-compose.vm.yml` in this repo |
| Containers | `mdp-app-1` (Next.js plus the private dating Fastify on 127.0.0.1:3089) and `mdp-cloudflared-1` |
| Network | `mdp_net`, its own bridge. It is not attached to `rap-prod_*` or `rap-ops_*` |
| Host ports | **none** |
| Ingress | Cloudflare Tunnel `mdp-vm` (`a18f9def-ee53-468d-bec8-a7fdd97694f8`), remotely managed. Hostnames `meet-date-party.com`, `www`, `admin` and `vm` (test host) map to `http://app:3100` |
| DNS | apex, www and admin are proxied CNAMEs to `a18f9def-….cfargotunnel.com`. `vm` is a test host on the same target |
| Databases | Neon (unchanged): `neondb` for the social DB and `dating` for the dating module (`DATING_DATABASE_URL`) |
| Media | B2 / S3 (`MEDIA_DRIVER=s3`), unchanged |
| Secrets | `/opt/mdp/.env` (app) and `/opt/mdp/tunnel.env` (`TUNNEL_TOKEN`), both chmod 600 and owned by opc. Written by `ops/vm/write-env.sh` from the Render/Infisical `prod /render` key set. `APP_URL=https://meet-date-party.com`, `ADMIN_HOST=admin.meet-date-party.com` |
| Errors | Sentry (unchanged DSNs). It was kept instead of RAP's GlitchTip because it adds zero load to the VM and needs no change to RAP's ops stack |

## Caps (docker-compose.vm.yml)

| | app | cloudflared |
|---|---|---|
| cpus | 1.0 | 0.25 |
| mem_limit / memswap_limit | 1536m / 1536m (no swap) | 128m / 128m |
| pids_limit | 256 | 64 |
| cpu_shares | 256 (RAP defaults to 1024, so RAP wins under contention) | 256 |
| blkio weight | 100 | 100 |
| oom_score_adj | 500 (the kernel kills MDP before RAP) | 500 |
| restart | unless-stopped | unless-stopped |
| Node heap | `NODE_OPTIONS=--max-old-space-size=1100` | – |

Logs rotate at 10 MB × 3 files. Both containers set `no-new-privileges`.

Background work: the 2-hourly import/cleanup (`POST /api/jobs/run` from the Worker `mdp-job-cron`) runs inside
the app container, so it is held to the same 1 CPU / 1.5 GB caps.

## Deploy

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
| The VM or tunnel is down and Render still exists | `ops/vm/rollback.sh render` (sets apex, www and admin back to `meet-date-party.onrender.com`) |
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
- API token `mdp-vm-tunnel-edit` (Account › Cloudflare Tunnel: Edit) was created for the tunnel setup. It is stored
  only in the git-ignored `.local/cf-tunnel-api-token`. The tunnel run token is in `.local/cf-tunnel-run-token` and
  `/opt/mdp/tunnel.env`.
