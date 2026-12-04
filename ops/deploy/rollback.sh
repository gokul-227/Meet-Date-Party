#!/usr/bin/env bash
# Runs ON the VM. Re-points app and worker at an earlier image tag (default: the
# previous successful deploy) without running migrations (they are additive), then
# waits for readiness. Database restores are a separate, deliberate step (ops/backup/restore.sh).
#
#   ops/deploy/rollback.sh            # previous tag from /opt/mdp/state/previous-tag
#   ops/deploy/rollback.sh <tag>
set -euo pipefail
cd "$(dirname "$0")"
: "${MDP_ENV_FILE:=/opt/mdp/.env}" "${STATE_DIR:=/opt/mdp/state}"
export MDP_ENV_FILE
TAG="${1:-$(cat "$STATE_DIR/previous-tag" 2>/dev/null || true)}"
[ -n "$TAG" ] || { echo "no previous tag recorded; pass one explicitly" >&2; exit 1; }
IMAGE="meet-date-party:$TAG"
docker image inspect "$IMAGE" >/dev/null || { echo "image $IMAGE is not present on this host" >&2; exit 1; }
export MDP_IMAGE="$IMAGE"
dc() { docker compose --env-file "$MDP_ENV_FILE" -f docker-compose.prod.yml "$@"; }
echo "== rolling back app and worker to $IMAGE"
dc up -d --no-deps app
for _ in $(seq 1 40); do
  status="$(docker inspect -f '{{.State.Health.Status}}' "$(dc ps -q app)" 2>/dev/null || echo starting)"
  [ "$status" = healthy ] && break
  sleep 5
done
[ "$status" = healthy ] || { echo "rolled-back app is not healthy" >&2; dc logs --tail 80 app; exit 1; }
dc up -d --no-deps worker
mkdir -p "$STATE_DIR"
echo "$TAG" > "$STATE_DIR/current-tag"
echo "$(date -u +%FT%TZ) rolled back to $TAG" >> "$STATE_DIR/deploy-history.log"
echo "== rollback to $TAG complete"
