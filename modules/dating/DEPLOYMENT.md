# Deployment and rollback

Pairly is not deployed by this repository setup. Local startup, a build and a release-ready deployment are separate acceptance gates.

## Prepare

1. Provision PostgreSQL 17 or a compatible supported version with a restricted app role and encrypted connections. Set `DATABASE_URL` outside source control.
2. Set `APP_ORIGIN` to the exact HTTPS public origin, `NODE_ENV=production`, SMTP settings and sender-domain authentication. Verify real email delivery to controlled addresses.
3. Build with `npm ci` and `npm run build`. Run migrations once as a deployment job: `npm run db:migrate`. Migrations are tracked and serialized; take a database backup before schema changes.
4. Run `npm start` using a process manager on loopback port 3079 (or configured `PORT`). Reverse-proxy the public HTTPS origin to that port, including WebSocket upgrades and correct timeouts. Static `dist/` assets are served by the production API. With more than one app process, set `REDIS_URL` on every one of them (the VM compose file does): live events (new message, typing, sign-out) are published on the Redis channel `mdp:dating:live` and each process re-checks the receiving socket's session before sending. Without Redis, or while it is down, each process delivers only to its own sockets.
5. Persist `.data/media` outside ephemeral application containers with restricted permissions and backups. Current code uses local files; S3-compatible storage is a planned adapter, not implemented deployment infrastructure.
6. Configure Stripe test credentials/prices and signed webhook delivery to `/api/v1/webhooks/billing`. The current implementation deliberately rejects live keys/events. Verify subscription creation, update, expiry/cancellation and duplicate events with controlled sandbox accounts before claiming billing acceptance.

## Verify

Check `/api/v1/health`, complete controlled account registration/verification, profile/photo, reciprocal matching, two-session realtime messaging, blocking/reporting, admin authorization and audit records. Confirm secure cookies and allowed-origin enforcement through the actual public HTTPS proxy. Run smoke tests after each release and record deployed commit, configuration version and results.

## Operational requirements

Back up and restore PostgreSQL and media together. Monitor errors, latency, database connections, disk usage and abuse reports without logging message contents/secrets. Staff moderation and define privacy/retention policies. Current websocket fan-out and rate-limit state are process-local: use one API process until shared pub/sub and distributed controls are implemented and tested.

Create an administrator through an audited operator database process; never allow self-assigned roles. Seeded developer admin credentials must never exist in deployed real-user data.

## Rollback

Keep the previous build/runtime and encrypted backups. Roll back application code only when its schema remains compatible. The initial migration is forward-only; do not drop data as a routine rollback. For incompatible future migrations, test an explicit restoration or forward-repair procedure in staging first. Never delete Docker volumes to solve an application deployment issue.

## Container build

A multi-stage `Dockerfile` pins the observed Node24 Alpine image digest and builds the client, then runs the server as the unprivileged Node user. The build compiles server and migration TypeScript into JavaScript with `tsconfig.runtime.json`; runtime does not need development-only `tsx`. Docker sets `HOST=0.0.0.0`; local startup defaults to loopback. The image must receive secrets and `DATABASE_URL` at runtime; it contains no seed accounts or local `.data` content.

```sh
docker build -t pairly:local .
# Use your deployment network/database; do not paste production secrets into history.
docker run --rm --env-file /secure/path/pairly.env pairly:local node .server/scripts/migrate.js
docker run --name pairly --env-file /secure/path/pairly.env -p 127.0.0.1:3079:3079 -v pairly-media:/app/.data/media pairly:local
```

Inside a container, `127.0.0.1` is the container itself. Use a reachable database service hostname in `DATABASE_URL`, not the local host default. Terminate HTTPS at the reverse proxy and preserve WebSocket upgrades. Container build/start acceptance must be recorded separately from the application build.
