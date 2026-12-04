# Infrastructure agent report (phase 3 and phase 16 ops)

## Implemented
- **Production compose** `ops/deploy/docker-compose.prod.yml` (project `mdp-prod`): `internal` (internal-only) and `edge` networks; social-db `postgis/postgis:18-3.7` (overridable via `SOCIAL_DB_IMAGE`), with data checksums, tuned `postgresql.conf` and an init SQL for postgis, pg_trgm and pg_stat_statements; dating-db `postgres:17`; `app` with an `/api/health/ready` healthcheck; `worker` (`npm run worker`, same image, `WORKER_INTERVAL_SECONDS`, image healthcheck disabled because it serves no port); Caddy (apex, www to apex redirect, admin host, HSTS, zstd/gzip, `-Server`, active health check). json-file logging 20m x 5, resource limits, restart policies and media volumes. Only Caddy publishes ports, and those are configurable (`MDP_HTTP_PORT`/`MDP_HTTPS_PORT`) for a shared VM.
- **Image tag check (Docker Hub API):** `postgis/postgis:18-3.7` exists but is **amd64 only**. The Oracle A1 VM is arm64, so the documented alternative is `imresamu/postgis:18-3.6` (multi-arch, PostGIS 3.6).
- **Dockerfile:** the runtime now copies `src/` so `tsx scripts/worker.ts` can resolve `@/lib/*`. tsx and prisma were already in node_modules. The HEALTHCHECK now uses `/api/health/live`. The image stays non-root (uid 1000) on the pinned base.
- **compose.yaml:** social-db uses the PostGIS image plus the init SQL. Added the `DATA_SOURCE_SECRET` and `ADMIN_HOST` env vars and a `worker` service.
- **.env.example:** added `DATA_SOURCE_SECRET`, `WORKER_INTERVAL_SECONDS` and `ADMIN_HOST` (names only). It also documents that Ticketmaster and other source keys are stored encrypted in the DB and are not env vars.
- **Backups:** `ops/backup/mdp-backup.sh`, `restore.sh` (drill target by default; prod needs `--yes` and app/worker stopped), `backup.env.example`, `systemd/mdp-backup.{service,timer}` (03:15 UTC).
- **Deploy:** `ops/deploy/manual-deploy.sh` (workstation: build for arm64, save|ssh load or registry push, copy files, detached remote deploy, public check), `ops/deploy/deploy.sh` (VM: migrate both DBs, rolling restart, readiness gate, automatic rollback), `ops/deploy/rollback.sh`.
- **CI** `.github/workflows/ci.yml`: verify job (PostGIS and Postgres 17 service containers; lint, typecheck root and dating, vitest, dating tests, build, audit as non-blocking), docker job (image build and prod compose config), optional e2e Playwright job. **Not verified remotely: GitHub Actions is blocked by account billing.**
- **Docs:** `docs/ops/MONITORING.md` and `docs/ops/RUNBOOK.md`.

## Validation (exact results)
- `docker build .` succeeded (exit 0) against the current working tree. Inside the image, `tsx` resolved the `@/lib/db` alias ("alias ok") and the process runs as uid 1000.
- `docker compose -f ops/deploy/docker-compose.prod.yml config --quiet` with inline dummy env: OK. `docker compose config --quiet` (root compose.yaml): OK.
- `caddy validate` (caddy:2-alpine) on the Caddyfile: "Valid configuration".
- `bash -n` on all 5 scripts: OK. `shellcheck`: clean (2 documented disables). `actionlint ci.yml`: clean.

## Known gaps
- `scripts/worker.ts` and the `worker` npm script do not exist yet (data agent). The worker service fails until they land.
- Deploy and backup scripts have not run against a real VM (no SSH by rule). The restore drill is still outstanding.
- If MDP shares RAP's VM, the 80/443 edge needs an owner decision. The recommended option changes RAP's Caddyfile, which is out of scope here (RUNBOOK section 5).
