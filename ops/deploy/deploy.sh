#!/usr/bin/env bash
# Runs ON the VM (invoked by manual-deploy.sh, or by hand). Deploys an image tag that is
# already loaded locally, with a health gate and automatic rollback.
#
#   ops/deploy/deploy.sh <tag>        # e.g. a git SHA; image = meet-date-party:<tag>
#
# Steps: record the current tag -> migrate social (prisma migrate deploy) and dating
# -> recreate app, wait for /api/health/ready -> recreate worker -> record the new tag.
# On failure the previous tag is redeployed (rollback.sh). Migrations are forward-only
# and additive, so the previous image keeps working against the migrated schema.
set -euo pipefail
TAG="${1:?usage: deploy.sh <tag>}"
cd "$(dirname "$0")"
: "${MDP_ENV_FILE:=/opt/mdp/.env}" "${STATE_DIR:=/opt/mdp/state}"
export MDP_ENV_FILE
mkdir -p "$STATE_DIR"
dc() { docker compose --env-file "$MDP_ENV_FILE" -f docker-compose.prod.yml "$@"; }
IMAGE="meet-date-party:$TAG"
docker image inspect "$IMAGE" >/dev/null || { echo "image $IMAGE is not loaded" >&2; exit 1; }
PREV="$(cat "$STATE_DIR/current-tag" 2>/dev/null || true)"
export MDP_IMAGE="$IMAGE"

rollback() {
  rc=$?
  [ "$rc" -eq 0 ] && return 0
  echo "== deploy of $TAG failed (exit $rc)"
  ../slack-notify.sh ":x: Meet-Date-Party deploy of $TAG failed (exit $rc), rolling back to ${PREV:-none}" || true
  if [ -n "$PREV" ] && [ "$PREV" != "$TAG" ]; then
    echo "== rolling back to $PREV"
    if "$(pwd)/rollback.sh" "$PREV"; then
      ../slack-notify.sh ":leftwards_arrow_with_hook: Meet-Date-Party rolled back to $PREV" || true
    else
      echo "!! rollback failed: manual intervention required" >&2
      SLACK_CHANNEL="${SLACK_CHANNEL_ALERTS_CRITICAL:-}" ../slack-notify.sh ":rotating_light: Meet-Date-Party rollback to $PREV FAILED: manual intervention required" || true
    fi
  fi
  exit "$rc"
}
trap rollback EXIT

echo "== starting databases"
dc up -d --wait social-db dating-db

echo "== migrating social (prisma migrate deploy)"
dc run --rm --no-deps -T app npm run db:migrate
echo "== migrating dating"
dc run --rm --no-deps -T app npm run dating:migrate

echo "== restarting app on $IMAGE"
dc up -d --no-deps app
for _ in $(seq 1 40); do
  status="$(docker inspect -f '{{.State.Health.Status}}' "$(dc ps -q app)" 2>/dev/null || echo starting)"
  [ "$status" = healthy ] && break
  [ "$status" = unhealthy ] && { echo "app is unhealthy" >&2; dc logs --tail 80 app; exit 1; }
  sleep 5
done
[ "$status" = healthy ] || { echo "app did not become healthy" >&2; dc logs --tail 80 app; exit 1; }
dc exec -T app node -e "fetch('http://127.0.0.1:3100/api/health/ready').then(async r=>{console.log(await r.text());process.exit(r.ok?0:1)})"

echo "== restarting worker and edge"
dc up -d --no-deps worker
dc up -d caddy

echo "$PREV" > "$STATE_DIR/previous-tag"
echo "$TAG" > "$STATE_DIR/current-tag"
echo "$(date -u +%FT%TZ) deployed $TAG (previous ${PREV:-none})" >> "$STATE_DIR/deploy-history.log"
echo "== deployed $TAG"
../slack-notify.sh ":rocket: Meet-Date-Party deployed $TAG (previous ${PREV:-none}), health ready" || true
