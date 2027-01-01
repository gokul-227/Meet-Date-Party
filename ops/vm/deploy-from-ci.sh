#!/usr/bin/env bash
# Forced command for the GitHub Actions deploy key (see docs/ops/VM.md "CI deploy key").
# authorized_keys: command="/opt/mdp/deploy-from-ci.sh",no-pty,no-agent-forwarding,no-port-forwarding,no-X11-forwarding,restrict ssh-ed25519 ... mdp-ci-deploy
# The client sends only the 12-char image tag as the SSH command and the job's short-lived GITHUB_TOKEN on stdin.
# Pulls ghcr.io/<owner>/meet-date-party:<tag> with a throwaway docker config (opc's own config is untouched),
# retags it to meet-date-party:<tag> and rolls app (new beside old, then switch) and worker of compose project mdp. Touches nothing of RAP's.
set -euo pipefail
TAG="${SSH_ORIGINAL_COMMAND:-}"
[[ "$TAG" =~ ^[0-9a-f]{12}$ ]] || { echo "refused: expected a 12-char hex tag" >&2; exit 2; }
IMG="ghcr.io/gokul-227/meet-date-party:$TAG"
exec 9>/opt/mdp/.deploy.lock; flock -w 600 9 || { echo "another deploy is running" >&2; exit 3; }
CFG="$(mktemp -d)"; trap 'rm -rf "$CFG"' EXIT
head -c 4096 | DOCKER_CONFIG="$CFG" docker login ghcr.io -u x-access-token --password-stdin >/dev/null
# Background I/O priority for the pull, like deploy.sh's throttled ship (protects RAP's latency).
# Retried: a pull can fail while another product's images are being loaded or pruned on the same host.
for try in 1 2 3; do
  DOCKER_CONFIG="$CFG" nice -n 19 ionice -c3 docker pull -q "$IMG" && break
  [ "$try" = 3 ] && { echo "could not pull $TAG" >&2; exit 6; }
  sleep 20
done
docker tag "$IMG" "meet-date-party:$TAG"
cd /opt/mdp
echo "MDP_TAG=$TAG" > tag.env
{ cat tag.env; echo "via ci"; date -u; } >> deploy-history.log
C=(docker compose -p mdp --env-file tag.env --env-file db.env -f docker-compose.yml)
app_ids() { docker ps -aq --filter label=com.docker.compose.project=mdp --filter label=com.docker.compose.service=app | sort; }
health() { docker inspect -f '{{.State.Health.Status}}' "$1" 2>/dev/null || echo missing; }
# Rolling: start the new app beside the old one, switch only once it is healthy, so visitors never see a 502.
# cloudflared reaches the service name "app", which Docker DNS resolves to every running app container.
OLD="$(app_ids)"
if [ -z "$OLD" ]; then
  "${C[@]}" up -d --no-deps app
else
  "${C[@]}" up -d --no-deps --no-recreate --scale app=2 app
fi
NEW="$(comm -13 <(echo "$OLD") <(app_ids) | head -1)"
[ -n "$NEW" ] || NEW="$(app_ids | head -1)"
ok=0
for _ in $(seq 72); do
  [ "$(health "$NEW")" = healthy ] && { ok=1; break; }
  sleep 5
done
if [ "$ok" != 1 ]; then
  # The new version never became healthy: keep serving the old one.
  [ -n "$OLD" ] && { docker rm -f "$NEW" >/dev/null 2>&1 || true; }
  echo "new app not healthy; kept the previous version" >&2; exit 4
fi
for id in $OLD; do docker stop -t 30 "$id" >/dev/null && docker rm "$id" >/dev/null; done
# The worker has no web port to probe: a good one is still on its first start after 20 s. One that keeps
# crashing goes back to the version it ran before, and the deploy fails so that somebody looks.
worker() { docker ps -aq --filter label=com.docker.compose.project=mdp --filter label=com.docker.compose.service=worker | head -1; }
PREV="$(docker inspect -f '{{.Config.Image}}' "$(worker)" 2>/dev/null | cut -d: -f2 || true)"
"${C[@]}" up -d --no-deps worker
sleep 20
if [ "$(docker inspect -f '{{.State.Running}} {{.RestartCount}}' "$(worker)" 2>/dev/null)" != "true 0" ]; then
  docker logs --tail 15 "$(worker)" >&2 || true
  if [[ "$PREV" =~ ^[0-9a-f]{12}$ ]] && [ "$PREV" != "$TAG" ]; then MDP_TAG="$PREV" "${C[@]}" up -d --no-deps worker || true; fi
  echo "the new worker keeps crashing; it runs ${PREV:-nothing} again" >&2; exit 5
fi
echo "healthy $TAG"
docker image rm "$IMG" >/dev/null 2>&1 || true
# Keep the 3 newest local meet-date-party tags for rollback (MDP_TAG=<tag> ops/vm/deploy.sh --no-build).
docker images meet-date-party --format '{{.CreatedAt}}\t{{.Tag}}' | sort -r | tail -n +4 | cut -f2 \
  | grep -vx "$TAG" | xargs -r -I{} docker image rm "meet-date-party:{}" >/dev/null 2>&1 || true
[ "$(health "$NEW")" = healthy ]
