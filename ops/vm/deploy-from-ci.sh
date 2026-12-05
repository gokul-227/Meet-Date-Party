#!/usr/bin/env bash
# Forced command for the GitHub Actions deploy key (see docs/ops/VM.md "CI deploy key").
# authorized_keys: command="/opt/mdp/deploy-from-ci.sh",no-pty,no-agent-forwarding,no-port-forwarding,no-X11-forwarding,restrict ssh-ed25519 ... mdp-ci-deploy
# The client sends only the 12-char image tag as the SSH command and the job's short-lived GITHUB_TOKEN on stdin.
# Pulls ghcr.io/gokul-227/meet-date-party:<tag> with a throwaway docker config (opc's own config is untouched),
# retags it to meet-date-party:<tag> and restarts only app and worker of compose project mdp. Touches nothing of RAP's.
set -euo pipefail
TAG="${SSH_ORIGINAL_COMMAND:-}"
[[ "$TAG" =~ ^[0-9a-f]{12}$ ]] || { echo "refused: expected a 12-char hex tag" >&2; exit 2; }
IMG="ghcr.io/gokul-227/meet-date-party:$TAG"
exec 9>/opt/mdp/.deploy.lock; flock -w 600 9 || { echo "another deploy is running" >&2; exit 3; }
CFG="$(mktemp -d)"; trap 'rm -rf "$CFG"' EXIT
head -c 4096 | DOCKER_CONFIG="$CFG" docker login ghcr.io -u x-access-token --password-stdin >/dev/null
# Background I/O priority for the pull, like deploy.sh's throttled ship (protects RAP's latency).
DOCKER_CONFIG="$CFG" nice -n 19 ionice -c3 docker pull -q "$IMG"
docker tag "$IMG" "meet-date-party:$TAG"
cd /opt/mdp
echo "MDP_TAG=$TAG" > tag.env
{ cat tag.env; echo "via ci"; date -u; } >> deploy-history.log
docker compose -p mdp --env-file tag.env --env-file db.env -f docker-compose.yml up -d --no-deps app worker
for _ in $(seq 60); do
  [ "$(docker inspect -f '{{.State.Health.Status}}' mdp-app-1 2>/dev/null)" = healthy ] && { echo "healthy $TAG"; break; }
  sleep 5
done
docker image rm "$IMG" >/dev/null 2>&1 || true
# Keep the 3 newest local meet-date-party tags for rollback (MDP_TAG=<tag> ops/vm/deploy.sh --no-build).
docker images meet-date-party --format '{{.CreatedAt}}\t{{.Tag}}' | sort -r | tail -n +4 | cut -f2 \
  | grep -vx "$TAG" | xargs -r -I{} docker image rm "meet-date-party:{}" >/dev/null 2>&1 || true
[ "$(docker inspect -f '{{.State.Health.Status}}' mdp-app-1)" = healthy ]
