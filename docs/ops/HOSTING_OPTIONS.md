# MDP hosting options: reuse RAP infrastructure or not

Date: 2026-12-04. Read-only review of `remote-ai-platform` (RAP) repo files and local memory notes. Nobody connected to the VM, so the live figures (actual RAM and disk use) are **not verified** and need a read-only check by the owner (see the end of this doc).

Owner constraint: **RAP must not be affected at any cost.** Cost must stay at $0.

## 1. What RAP uses today (from its repo)

| Item | Finding | Source |
|---|---|---|
| VM shape | Oracle Cloud A1 (arm64), **4 OCPU, about 22 GB RAM**, block storage | `infra/docker/postgres/postgresql.conf` header |
| Free-tier A1 allowance | 4 OCPU / 24 GB in total per tenancy | Oracle Always Free terms |
| Stack | compose project `rap-prod`: postgres 16, redis, api, worker, scheduler, caddy | `infra/docker/docker-compose.prod.yml` |
| Resource limits | postgres 16G / 3.0 CPU (shared_buffers 4GB, effective_cache_size 12GB), api 1G / 1.0, worker 1G / 1.0, scheduler 256M / 0.25, redis 256M, caddy 128M. That is about 18.6 GB and 5.25 CPU of caps on a 4 OCPU / 22 GB host | same |
| Ports 80/443 | Owned by RAP's Caddy (the only published ports) | same, `infra/docker/Caddyfile` |
| Edge / DNS | Cloudflare proxies the RAP hostnames; Caddy also terminates TLS with its own certificate | `infra/docker/Caddyfile` |
| Secrets | Infisical project `237deba5...` (envs prod, dev), exported to `/opt/rap/.env` | memory `secrets-handling`, compose header |
| Backups | systemd timer `rap-backup.timer` daily 02:30 UTC, encrypted dump plus offsite copy | `ops/backup/vm/*` |
| CI/deploys | GitHub Actions disabled (security incident), manual VM deploys until December; images built for arm64 | memory notes, `publish-api-image.yml` |

**Key conclusion:** RAP's VM already takes the whole Always Free A1 allowance (4 of 4 OCPU, about 22 of 24 GB). Its own limits are already overcommitted (caps add up to more than the host). MDP's limits add about 6.5 GB and 4.25 CPU (social-db 3G, dating-db 1G, app 1.5G, worker 512M, caddy 128M).

## 2. Options

| Option | Isolation risk to RAP | Cost | New accounts |
|---|---|---|---|
| **A.** Same VM, RAP Caddy reverse-proxies MDP hostnames to MDP Caddy on 8443 | **High.** Needs an edit and reload of RAP's Caddyfile; a typo or failed reload takes RAP offline. Also shares RAM, CPU, disk, and the Docker daemon (see the shared-host risks below) | $0 | None |
| **B.** Same VM, MDP Caddy takes 80/443 and RAP moves behind it | **Unacceptable.** RAP's edge would depend on MDP | $0 | None |
| **C.** Same VM, Cloudflare Tunnel (`cloudflared` container in `mdp-prod`, outbound only, no host ports) | **Medium.** No change to RAP's Caddy, ports, networks or files. The shared-host risks below still apply | $0 (Tunnel is free) | None (same Cloudflare account) |
| **D.** Second Always Free A1 VM in the same tenancy | **None at runtime**, but no capacity is free: RAP uses all 4 OCPU and about 22 GB. Only about 2 GB of A1 RAM is left, and MDP needs about 6.5 GB. The 2 free AMD micro VMs (1/8 OCPU, 1 GB) are too small. Making room would mean **shrinking RAP's VM**: a reboot plus a smaller DB cache, so it breaks the constraint | $0 only within the allowance | None |
| **E.** Same Infisical account with a **new MDP project**, same Cloudflare account with a **new zone** `meet-date-party.com` | **None.** Separate project, so separate secrets and tokens; a new zone does not touch RAP's zone | $0 (Infisical free projects, Cloudflare Free zone) | None. Use a new, zone-scoped Cloudflare API token, never RAP's |
| F. A second Oracle account (new tenancy) for MDP | None | $0 | Yes, but Oracle allows one Always Free tenancy per person, so this risks closure of **both** accounts. Not recommended |

### Risks of sharing the host (A and C)

- **Memory pressure / OOM killer:** caps already exceed the RAM. If RAP Postgres plus MDP grow at the same time, the kernel OOM killer can end RAP's Postgres. Mitigation: lower MDP caps (for example social-db 1.5G, app 1G), add `oom_score_adj` so MDP containers die first, add swap.
- **Disk:** RAP Postgres, backups and Docker images share one boot or block volume. A full disk stops RAP. Mitigation: MDP media on object storage, log rotation (already in MDP compose), a disk alarm.
- **CPU:** MDP builds are already done off the VM (`manual-deploy.sh` streams images), which is good. Runtime CPU caps protect RAP only partly.
- **Operations:** a `docker system prune`, Docker upgrade or VM reboot done for MDP also restarts RAP. MDP backups at 02:30 UTC would clash with RAP's backup, so schedule them at another time.

## 3. Recommendation

1. **Do E now in any case:** a new Infisical project for MDP (same account) and a new Cloudflare zone for `meet-date-party.com` (same account), with an MDP-only API token. No new accounts. No RAP impact.
2. **Hosting: given "RAP must not be affected at any cost", do not put MDP on RAP's VM, and do not resize it.** The only no-risk, $0 path is a host outside RAP's tenancy allowance. Because the A1 allowance is used up, the honest answer is: **the full RAP infra cannot be reused for compute without some risk to RAP.**
3. If the owner accepts a small, managed risk in exchange for $0 and no new accounts, use **C (Cloudflare Tunnel on the RAP VM)**, never A or B, and only with these conditions:
   - a read-only check first shows at least 8 GB free RAM ("available" in `free -h`) and at least 30 GB free disk;
   - MDP caps lowered and MDP set to be OOM-killed first;
   - nothing under `/opt/rap`, no `rap-prod_*` networks, no shared `docker` prune or restart;
   - MDP backups scheduled away from 02:30 UTC;
   - a one-command teardown ready (`docker compose -p mdp-prod down`).
4. If the owner wants zero risk, MDP needs compute that is not RAP's: either a new free account with another provider, or a paid instance. Both go against the "$0 and no new accounts" wish, so this is the owner's call (gate G1).

Impact on MDP files if C is chosen: add a `cloudflared` service (token from Infisical `/runtime`, for example `CLOUDFLARE_TUNNEL_TOKEN`), drop the `ports:` of `mdp-prod-caddy` or have the tunnel point straight at `app:3100`, and do not open 80/443 in the VCN. Runbook section 5 then gets option 3 "Cloudflare Tunnel". DNS records become tunnel CNAMEs instead of A records to the VM IP.

## 4. Read-only check the owner runs before deciding (no changes)

```sh
free -h; nproc; df -h /; docker stats --no-stream; docker system df
```

Decide with this: C is viable only if available RAM is 8 GB or more and free disk is 30 GB or more. Otherwise, do not co-host.
