#!/usr/bin/env bash
# Roll back MDP.
#   ops/vm/rollback.sh image <tag>   # previous image already on the VM (see /opt/mdp/deploy-history.log)
#   ops/vm/rollback.sh render        # point apex/www/admin back at Render (only while the Render service exists)
#   ops/vm/rollback.sh tunnel        # point apex/www/admin at the VM tunnel again
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
case "${1:-}" in
  image) MDP_TAG="${2:?tag}" "$ROOT/ops/vm/deploy.sh" --no-build ;;
  render|tunnel) "$ROOT/ops/vm/dns.sh" "$1" ;;
  *) echo "usage: $0 image <tag> | render | tunnel" >&2; exit 2 ;;
esac
