#!/usr/bin/env bash
# Manual production deploy from the owner's workstation (GitHub Actions is blocked by
# account billing). Modelled on RAP's manual-deploy.sh, but for the separate mdp-prod project.
#
#   VM_HOST=<vm ip> ops/deploy/manual-deploy.sh
#
# 1. builds the image for the VM's platform (default linux/arm64, Oracle A1), tagged with
#    the git SHA (or a UTC timestamp outside git)
# 2. streams it to the VM with docker save | ssh docker load (no registry needed;
#    set MDP_REGISTRY to push to a registry instead)
# 3. copies the compose, Caddy, postgres and deploy files to /opt/mdp/repo
# 4. runs ops/deploy/deploy.sh <tag> detached on the VM (migrate both DBs, rolling
#    restart, health gate, automatic rollback) and follows its log
# 5. checks the public readiness endpoint
# Nothing secret is printed; runtime secrets live only in /opt/mdp/.env on the VM (Infisical).
set -euo pipefail
cd "$(dirname "$0")/../.."
: "${VM_HOST:?set VM_HOST}"
KEY="${VM_SSH_KEY_FILE:?set VM_SSH_KEY_FILE}"; TARGET="${VM_USER:?set VM_USER}@$VM_HOST"
PLATFORM="${PLATFORM:-linux/arm64}"
PUBLIC_URL="${PUBLIC_URL:-https://meet-date-party.com}"
REMOTE=/opt/mdp/repo
if git rev-parse --git-dir >/dev/null 2>&1; then
  [ -z "$(git status --porcelain --untracked-files=no)" ] || [ "${ALLOW_DIRTY:-0}" = 1 ] \
    || { echo "working tree has uncommitted changes (ALLOW_DIRTY=1 to override)" >&2; exit 1; }
  TAG="$(git rev-parse --short=12 HEAD)"
else
  TAG="manual-$(date -u +%Y%m%dT%H%M%SZ)"
fi
IMAGE="meet-date-party:$TAG"
ssh_vm() { ssh -o ServerAliveInterval=15 -i "$KEY" "$TARGET" "$@"; }

echo "== building $IMAGE for $PLATFORM"
docker build --platform "$PLATFORM" -t "$IMAGE" .

if [ -n "${MDP_REGISTRY:-}" ]; then
  docker tag "$IMAGE" "$MDP_REGISTRY:$TAG"; docker push "$MDP_REGISTRY:$TAG"
  ssh_vm "docker pull '$MDP_REGISTRY:$TAG' && docker tag '$MDP_REGISTRY:$TAG' '$IMAGE'"
else
  echo "== shipping image to the VM"
  docker save "$IMAGE" | gzip -1 | ssh_vm 'gunzip | docker load' | tail -2
fi

echo "== copying deploy files"
ssh_vm "mkdir -p $REMOTE/ops/deploy/postgres $REMOTE/ops/backup/systemd"
scp -q -i "$KEY" ops/deploy/docker-compose.prod.yml ops/deploy/Caddyfile ops/deploy/deploy.sh ops/deploy/rollback.sh "$TARGET:$REMOTE/ops/deploy/"
scp -q -i "$KEY" ops/deploy/postgres/postgresql.conf ops/deploy/postgres/01-extensions.sql "$TARGET:$REMOTE/ops/deploy/postgres/"
scp -q -i "$KEY" ops/backup/mdp-backup.sh ops/backup/restore.sh "$TARGET:$REMOTE/ops/backup/"
scp -q -i "$KEY" ops/backup/systemd/mdp-backup.service ops/backup/systemd/mdp-backup.timer "$TARGET:$REMOTE/ops/backup/systemd/"

echo "== deploying $TAG"
# Detached so a dropped SSH session never stops deploy.sh halfway; then follow its log.
ssh_vm "rm -f /tmp/mdp-deploy.rc && setsid nohup bash -c 'bash $REMOTE/ops/deploy/deploy.sh $TAG > /tmp/mdp-deploy.log 2>&1; echo \$? > /tmp/mdp-deploy.rc' >/dev/null 2>&1 < /dev/null &"
# shellcheck disable=SC2016  # expands on the VM, not locally
ssh_vm 'until [ -f /tmp/mdp-deploy.rc ]; do sleep 5; done; cat /tmp/mdp-deploy.log; exit "$(cat /tmp/mdp-deploy.rc)"'

echo "== public check"
curl -fsS -m 15 -A mdp-deploy-smoke/1.0 "$PUBLIC_URL/api/health/ready" && echo && echo "live: $TAG"
