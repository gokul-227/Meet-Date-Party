#!/usr/bin/env bash
# Deploy Meet-Date-Party to the shared Oracle VM (isolated compose project "mdp", /opt/mdp).
#   ops/vm/deploy.sh              # build HEAD of origin/main (clean worktree), ship, restart mdp only
#   MDP_TAG=<tag> ops/vm/deploy.sh --no-build   # re-ship/roll back to an image already on the VM
# Builds linux/arm64 on THIS machine (never on the VM: a Next.js build would compete with RAP for CPU/RAM),
# streams it with docker save | ssh docker load, then `docker compose -p mdp up -d`. Touches nothing of RAP's.
# Secrets are never printed: /opt/mdp/.env and /opt/mdp/tunnel.env are written by ops/vm/write-env.sh.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
VM="${VM:?set VM=user@host (kept out of the public repo)}"; KEY="${VM_SSH_KEY_FILE:?set VM_SSH_KEY_FILE}"
ssh_vm() { ssh -o ServerAliveInterval=15 -i "$KEY" "$VM" "$@"; }
BUILD=1; [ "${1:-}" = "--no-build" ] && BUILD=0

if [ "$BUILD" = 1 ]; then
  git -C "$ROOT" fetch -q origin main
  REF="${REF:-origin/main}"; MDP_TAG="$(git -C "$ROOT" rev-parse --short=12 "$REF")"
  WT="$(mktemp -d)/mdp-build"; git -C "$ROOT" worktree add -q --detach "$WT" "$REF"
  trap 'git -C "$ROOT" worktree remove --force "$WT" 2>/dev/null || true' EXIT
  echo "== building meet-date-party:$MDP_TAG (linux/arm64) on this machine"
  # Optional Sentry source-map upload: SENTRY_AUTH_TOKEN / SENTRY_ORG / SENTRY_PROJECT from this shell (e.g.
  # `infisical run --env=prod -- ops/vm/deploy.sh`) go in as BuildKit secrets, never as build args or image layers.
  SECRETS=()
  for v in SENTRY_AUTH_TOKEN SENTRY_ORG SENTRY_PROJECT; do
    if [ -n "${!v:-}" ]; then SECRETS+=(--secret "id=$(echo "$v" | tr A-Z a-z),env=$v"); fi
  done
  if [ -n "${SENTRY_AUTH_TOKEN:-}" ]; then echo "== Sentry source maps: upload on"; else echo "== Sentry source maps: skipped (no SENTRY_AUTH_TOKEN)"; fi
  docker buildx build --platform linux/arm64 --build-arg GIT_SHA="$(git -C "$ROOT" rev-parse "$REF")" ${SECRETS[@]+"${SECRETS[@]}"} \
    --load -t "meet-date-party:$MDP_TAG" "$WT"
  echo "== shipping image (nice/ionice on the VM so the load step stays background priority)"
  # Rate-limited (SHIP_KBPS, default 4000 KB/s): an unthrottled 1.8 GB load made dockerd's layer extraction lift RAP's
  # TTFB from ~330 to ~720 ms on 2026-12-05. The VM-side nice/ionice does not reach dockerd, the throttle does.
  docker save "meet-date-party:$MDP_TAG" | gzip -1 | ssh_vm "gunzip | nice -n 19 ionice -c3 python3 -c 'import sys,time
r=int(sys.argv[1])*1024;o=sys.stdout.buffer
while True:
  b=sys.stdin.buffer.read(r)
  if not b: break
  o.write(b);o.flush();time.sleep(1)' ${SHIP_KBPS:-4000} | docker load"
fi
: "${MDP_TAG:?set MDP_TAG}"

echo "== updating compose file and starting mdp:$MDP_TAG"
scp -q -i "$KEY" "$ROOT/docker-compose.vm.yml" "$VM:/opt/mdp/docker-compose.yml"
ssh_vm "cd /opt/mdp && echo MDP_TAG=$MDP_TAG > tag.env && cat tag.env >> deploy-history.log && date -u >> deploy-history.log \
  && docker compose -p mdp --env-file tag.env --env-file db.env -f docker-compose.yml up -d --remove-orphans"

echo "== waiting for health"
for i in $(seq 60); do
  s=$(ssh_vm "docker ps -q --filter label=com.docker.compose.project=mdp --filter label=com.docker.compose.service=app | head -1 | xargs -r docker inspect -f '{{.State.Health.Status}}'" 2>/dev/null || true)
  [ "$s" = healthy ] && break; sleep 5
done
echo "container: $s"
curl -fsS -o /dev/null -w 'public /api/health: %{http_code} %{time_total}s\n' "${PUBLIC_URL:-https://meet-date-party.com}/api/health"
ssh_vm "docker image ls meet-date-party --format '{{.Tag}} {{.CreatedSince}}' | tail -n +4 | awk '{print \$1}' | xargs -r -I{} docker rmi meet-date-party:{} >/dev/null 2>&1 || true"
