#!/usr/bin/env bash
# Roll back MDP.
#   ops/vm/rollback.sh image <tag>   # previous image already on the VM (see /opt/mdp/deploy-history.log)
#   ops/vm/rollback.sh render        # point apex/www/admin back at Render. Render is SUSPENDED since 2026-12-05 (resume it
#                                    # first: POST /v1/services/srv-dc9fmkc0916s73aqf3h0/resume) and it uses Neon, which
#                                    # is read-only (ops/vm/migrate-from-neon.sh unfreeze). Gone once the owner deletes it.
#   ops/vm/rollback.sh tunnel        # point apex/www/admin at the VM tunnel again
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
case "${1:-}" in
  image) MDP_TAG="${2:?tag}" "$ROOT/ops/vm/deploy.sh" --no-build ;;
  render|tunnel) "$ROOT/ops/vm/dns.sh" "$1" ;;
  *) echo "usage: $0 image <tag> | render | tunnel" >&2; exit 2 ;;
esac
