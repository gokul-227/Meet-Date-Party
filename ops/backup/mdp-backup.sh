#!/usr/bin/env bash
# Nightly Meet-Date-Party backup on the production VM (modelled on RAP's ops/backup/vm).
#   - pg_dump -Fc of social (PostGIS) and dating, run inside the db containers
#   - tar of both media volumes
#   - sha256 manifest, local retention (LOCAL_KEEP), optional GPG encryption
#   - optional offsite copy to any S3-compatible endpoint (OCI Object Storage, R2, B2)
#   - one machine-readable report line; optional Slack webhook on failure
#
# Env file (root-only, chmod 600): /opt/mdp/backup.env (see backup.env.example).
# Never prints credentials. Never touches RAP's containers (project prefix mdp-prod).
set -euo pipefail
ENV_FILE="${MDP_BACKUP_ENV:-/opt/mdp/backup.env}"
# shellcheck disable=SC1090  # root-only env file chosen at runtime
if [ -f "$ENV_FILE" ]; then set -a; . "$ENV_FILE"; set +a; fi
: "${OUT_DIR:=/var/backups/mdp}" "${LOCAL_KEEP:=7}" "${COMPOSE_PROJECT:=mdp-prod}"
: "${OFFSITE_KEEP:=30}" "${OFFSITE_PREFIX:=mdp}"
SOCIAL_CT="${SOCIAL_CT:-$COMPOSE_PROJECT-social-db-1}"
DATING_CT="${DATING_CT:-$COMPOSE_PROJECT-dating-db-1}"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
WORK="$OUT_DIR/.work-$STAMP"
ARCHIVE="$OUT_DIR/meet-date-party-$STAMP.tar"
started=$(date +%s)

notify() { # message
  [ -n "${SLACK_WEBHOOK_URL:-}" ] || return 0
  curl -fsS -m 10 -H 'Content-Type: application/json' \
    --data "{\"text\":\"[mdp-backup] $1\"}" "$SLACK_WEBHOOK_URL" >/dev/null || true
}
cleanup() {
  rc=$?
  rm -rf "$WORK"
  if [ "$rc" -ne 0 ]; then
    echo "MDP_BACKUP status=failed exit=$rc stamp=$STAMP"
    notify "backup FAILED (exit $rc) at $STAMP on $(hostname)"
  fi
}
trap cleanup EXIT

umask 077
mkdir -p "$WORK"

dump() { # container user db outfile
  docker exec "$1" pg_dump -U "$2" -d "$3" -Fc --no-owner --no-privileges > "$4"
  # Verify the archive is readable (catches truncated dumps).
  docker exec -i "$1" pg_restore --list < "$4" > /dev/null
}
echo "== dumping social"
dump "$SOCIAL_CT" social social "$WORK/social.dump"
echo "== dumping dating"
dump "$DATING_CT" dating dating "$WORK/dating.dump"

echo "== archiving media volumes"
for vol in social_media dating_media; do
  docker run --rm -v "${COMPOSE_PROJECT}_${vol}:/src:ro" -v "$WORK:/out" alpine:3 \
    tar -C /src -czf "/out/$vol.tar.gz" .
done

docker exec "$SOCIAL_CT" psql -U social -d social -Atc \
  "select 'social_rows_users=' || count(*) from \"User\"" > "$WORK/counts.txt" 2>/dev/null || true
(cd "$WORK" && sha256sum ./* > SHA256SUMS)
tar -C "$WORK" -cf "$ARCHIVE" .

if [ -n "${BACKUP_GPG_RECIPIENT:-}" ]; then
  gpg --batch --yes --trust-model always -r "$BACKUP_GPG_RECIPIENT" -o "$ARCHIVE.gpg" -e "$ARCHIVE"
  rm -f "$ARCHIVE"; ARCHIVE="$ARCHIVE.gpg"
fi
sha256sum "$ARCHIVE" > "$ARCHIVE.sha256"
size=$(du -b "$ARCHIVE" | cut -f1)

offsite="skipped"
if [ -n "${OFFSITE_BUCKET:-}" ]; then
  : "${OFFSITE_ENDPOINT:?set OFFSITE_ENDPOINT with OFFSITE_BUCKET}"
  s3() { aws --endpoint-url "$OFFSITE_ENDPOINT" --region "${OFFSITE_REGION:-auto}" s3 "$@"; }
  s3 cp --only-show-errors "$ARCHIVE" "s3://$OFFSITE_BUCKET/$OFFSITE_PREFIX/$(basename "$ARCHIVE")"
  s3 cp --only-show-errors "$ARCHIVE.sha256" "s3://$OFFSITE_BUCKET/$OFFSITE_PREFIX/$(basename "$ARCHIVE").sha256"
  # Offsite retention: keep the newest OFFSITE_KEEP archives.
  s3 ls "s3://$OFFSITE_BUCKET/$OFFSITE_PREFIX/" | awk '{print $4}' | grep -E '^meet-date-party-.*\.tar(\.gpg)?$' | sort \
    | head -n "-$OFFSITE_KEEP" | while read -r old; do
        s3 rm --only-show-errors "s3://$OFFSITE_BUCKET/$OFFSITE_PREFIX/$old"
        s3 rm --only-show-errors "s3://$OFFSITE_BUCKET/$OFFSITE_PREFIX/$old.sha256" || true
      done
  offsite="ok"
fi

# Local retention.
find "$OUT_DIR" -maxdepth 1 -name 'meet-date-party-*.tar*' ! -name '*.sha256' -print | sort | head -n "-$LOCAL_KEEP" \
  | while read -r f; do rm -f "$f" "$f.sha256"; done

echo "MDP_BACKUP status=ok stamp=$STAMP archive=$(basename "$ARCHIVE") bytes=$size offsite=$offsite seconds=$(( $(date +%s) - started ))"
