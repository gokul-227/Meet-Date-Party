#!/usr/bin/env bash
# Restore a Meet-Date-Party backup archive produced by mdp-backup.sh.
#
#   ops/backup/restore.sh <archive.tar|archive.tar.gpg> [--target drill|prod] [--yes]
#
# Default target is "drill": restores into throwaway databases (social_restore_drill,
# dating_restore_drill) inside the running db containers and prints row counts, leaving
# production untouched. --target prod replaces the live databases and media and requires
# --yes plus the app and worker to be stopped first (docs/ops/RUNBOOK.md, restore drill).
set -euo pipefail
ARCHIVE="${1:?usage: restore.sh <archive> [--target drill|prod] [--yes]}"; shift
TARGET=drill; YES=0
while [ $# -gt 0 ]; do
  case "$1" in
    --target) TARGET="$2"; shift 2 ;;
    --yes) YES=1; shift ;;
    *) echo "unknown argument $1" >&2; exit 2 ;;
  esac
done
: "${COMPOSE_PROJECT:=mdp-prod}"
SOCIAL_CT="${SOCIAL_CT:-$COMPOSE_PROJECT-social-db-1}"
DATING_CT="${DATING_CT:-$COMPOSE_PROJECT-dating-db-1}"
WORK="$(mktemp -d)"; trap 'rm -rf "$WORK"' EXIT

if [ -f "$ARCHIVE.sha256" ]; then (cd "$(dirname "$ARCHIVE")" && sha256sum -c "$(basename "$ARCHIVE").sha256"); fi
case "$ARCHIVE" in
  *.gpg) gpg --batch -d "$ARCHIVE" | tar -C "$WORK" -xf - ;;
  *) tar -C "$WORK" -xf "$ARCHIVE" ;;
esac
(cd "$WORK" && sha256sum -c SHA256SUMS)

restore_db() { # container user db dumpfile
  docker exec "$1" psql -U "$2" -d postgres -v ON_ERROR_STOP=1 -c "DROP DATABASE IF EXISTS \"$3\" WITH (FORCE)" -c "CREATE DATABASE \"$3\" OWNER \"$2\""
  docker exec -i "$1" pg_restore -U "$2" -d "$3" --no-owner --no-privileges --exit-on-error < "$4"
}

if [ "$TARGET" = drill ]; then
  restore_db "$SOCIAL_CT" social social_restore_drill "$WORK/social.dump"
  restore_db "$DATING_CT" dating dating_restore_drill "$WORK/dating.dump"
  echo "== drill counts"
  docker exec "$SOCIAL_CT" psql -U social -d social_restore_drill -Atc 'select count(*) as users from "User"'
  docker exec "$SOCIAL_CT" psql -U social -d social_restore_drill -Atc 'select postgis_lib_version()'
  docker exec "$DATING_CT" psql -U dating -d dating_restore_drill -Atc "select count(*) from information_schema.tables where table_schema='public'"
  for vol in social_media dating_media; do echo "$vol: $(tar -tzf "$WORK/$vol.tar.gz" | wc -l) entries"; done
  echo "Drill OK. Drop the drill databases when done:"
  echo "  docker exec $SOCIAL_CT psql -U social -d postgres -c 'DROP DATABASE social_restore_drill'"
  echo "  docker exec $DATING_CT psql -U dating -d postgres -c 'DROP DATABASE dating_restore_drill'"
  exit 0
fi

[ "$TARGET" = prod ] || { echo "target must be drill or prod" >&2; exit 2; }
[ "$YES" = 1 ] || { echo "refusing to overwrite production without --yes" >&2; exit 2; }
if docker ps --format '{{.Names}}' | grep -qE "^$COMPOSE_PROJECT-(app|worker)-"; then
  echo "stop app and worker first: docker compose -p $COMPOSE_PROJECT stop app worker" >&2; exit 2
fi
restore_db "$SOCIAL_CT" social social "$WORK/social.dump"
restore_db "$DATING_CT" dating dating "$WORK/dating.dump"
for vol in social_media dating_media; do
  docker run --rm -v "${COMPOSE_PROJECT}_${vol}:/dst" -v "$WORK:/in:ro" alpine:3 \
    sh -c "find /dst -mindepth 1 -delete && tar -C /dst -xzf /in/$vol.tar.gz && chown -R 1000:1000 /dst"
done
echo "Production restore complete. Start app and worker, then verify /api/health/ready."
