# Meet-Date-Party operations runbook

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
