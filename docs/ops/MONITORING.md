# Meet-Date-Party monitoring

Modelled on RAP's setup: UptimeRobot free tier, Slack alerts, health endpoints and Docker json-file logs. Nothing here is live until the owner deploys and creates the monitors.

## Health endpoints

| Endpoint | Meaning | Used by |
|---|---|---|
| `GET /api/health/live` | Process is up. No DB call. | Image HEALTHCHECK, Caddy active health check |
| `GET /api/health/ready` | Social DB answers `SELECT 1` and PostGIS reports a version. Returns 503 `{"status":"unavailable"}` otherwise. | Compose `app` healthcheck, deploy gate, UptimeRobot |
| `GET /api/dating/v1/health` | Private dating service, through the Next.js proxy | UptimeRobot (keyword) |

## UptimeRobot monitors (owner creates these after first deploy)

| Name | Type | URL | Interval | Expect |
|---|---|---|---|---|
| MDP live | HTTP(s) | `https://meet-date-party.com/api/health/live` | 5 min | 200 |
| MDP ready | Keyword | `https://meet-date-party.com/api/health/ready` | 5 min | keyword `"ready"` present |
| MDP dating | HTTP(s) | `https://meet-date-party.com/api/dating/v1/health` | 5 min | 200 |
| MDP admin host | HTTP(s) | `https://admin.meet-date-party.com/api/health/live` | 5 min | 200 (TLS and routing for the admin host; never monitor an authenticated admin page) |
| MDP TLS expiry | built into the HTTP monitors | | | alert at 14 days |

Alert contact: the same Slack channel as RAP alerts, using a separate UptimeRobot "Slack" integration with an MDP-specific incoming webhook (stored in Infisical at `/alerts/SLACK_WEBHOOK_URL`). Name the monitors with the `MDP` prefix so they are distinguishable from RAP's monitors in the shared channel.

## Backup alerts

`ops/backup/mdp-backup.sh` prints one line per run (`MDP_BACKUP status=ok|failed ...`) to the journal and, if `SLACK_WEBHOOK_URL` is set in `/opt/mdp/backup.env`, posts to Slack on failure. Check with:

```sh
systemctl list-timers mdp-backup.timer
journalctl -u mdp-backup.service -n 50 | grep MDP_BACKUP
```

## Worker monitoring

The worker has no HTTP port, so it has no Docker healthcheck (`restart: unless-stopped` restarts crashes). Freshness is visible in Admin > Sources (last `ImportJob` per source). A weekly manual check: any enabled source whose last successful `ImportJob` is older than 3x its interval means the worker is stuck. `docker compose -p mdp-prod logs --tail 200 worker`.

## Logs

| What | Where |
|---|---|
| App, worker, DBs, Caddy | Docker json-file, rotated 20 MB x 5 per container: `docker compose -p mdp-prod logs -f <service>` (files under `/var/lib/docker/containers/<id>/`) |
| Deploys | `/opt/mdp/state/deploy-history.log`, last run in `/tmp/mdp-deploy.log` |
| Backups | `journalctl -u mdp-backup.service` |
| Postgres slow queries (> 1 s) and lock waits | `docker compose -p mdp-prod logs social-db` |

Never ship logs that contain request bodies to third parties. Logs must not contain user coordinates (ADR-005).
