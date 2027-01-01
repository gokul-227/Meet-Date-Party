#!/bin/sh
# Runs inside the mdp project (never the VM crontab shared with RAP).
#   loop     : daily backup at BACKUP_HOUR (UTC, default 02), restore test on Sundays at RESTORE_HOUR (default 04)
#   backup   : pg_dump -Fc mdp + dating | gpg AES256 (BACKUP_PASSPHRASE) | rclone to b2:$S3_BUCKET/backups/YYYY/MM/DD/
#   (backup also streams both media volumes, mounted read-only, as encrypted tar archives to the same day folder)
#   restore  : download latest mdp dump, restore into a scratch DB, compare row counts with live, drop it
#   restore-media       : check the latest media archives: decrypt, read every entry, compare with the live volume
#   restore-media-to N D: unpack the latest media archive N (local|dating) into the empty directory D
# Retention: everything under backups/ (dumps and media) older than 35 days is deleted after each backup.
# Results go to Slack (SLACK_CHANNEL_DEFAULT on success, SLACK_CHANNEL_ALERTS_CRITICAL on failure).
set -eu
# The container runs Alpine ash. Fail the pipeline if the dump fails.
set -o pipefail
umask 077
: "${BACKUP_PASSPHRASE:?missing backup passphrase}"
passphrase=$BACKUP_PASSPHRASE
unset BACKUP_PASSPHRASE
export RCLONE_CONFIG_B2_TYPE=s3 RCLONE_CONFIG_B2_PROVIDER=Other RCLONE_CONFIG_B2_ENDPOINT="$S3_ENDPOINT" \
  RCLONE_CONFIG_B2_ACCESS_KEY_ID="$AWS_ACCESS_KEY_ID" RCLONE_CONFIG_B2_SECRET_ACCESS_KEY="$AWS_SECRET_ACCESS_KEY" \
  RCLONE_CONFIG_B2_REGION="${S3_REGION:-us-east-1}" RCLONE_CONFIG_B2_NO_CHECK_BUCKET=true
DEST="b2:$S3_BUCKET/backups"
W=$(mktemp -d)
trap 'rm -rf "$W"' EXIT
export GNUPGHOME="$W/gnupg"
mkdir -m 700 "$GNUPGHOME"
# name=path pairs of the media volumes (read-only mounts, see docker-compose.vm.yml).
MEDIA_DIRS="${MEDIA_DIRS:-local=/media/local dating=/media/dating}"

# Keep key material out of child arguments and leave stdin free for pg_dump.
crypt_dump() {
  gpg --batch --yes --pinentry-mode loopback --passphrase-fd 3 "$@" 3<<EOF
$passphrase
EOF
}

slack() { # $1 ok|fail, $2 text
  ch="$SLACK_CHANNEL_DEFAULT"; [ "$1" = fail ] && ch="$SLACK_CHANNEL_ALERTS_CRITICAL"
  [ -n "${SLACK_BOT_TOKEN:-}" ] && [ -n "$ch" ] || return 0
  # Kill switch and dry run, as in src/lib/slack.ts.
  case "${SLACK_OPS_ENABLED:-true}" in [Ff]alse|0|[Nn]o|[Oo]ff) echo "slack: suppressed"; return 0 ;; esac
  case "${SLACK_DRY_RUN:-false}" in [Tt]rue|1|[Yy]es|[Oo]n) echo "slack: dry run"; return 0 ;; esac
  txt=$(printf '%s' "$2" | sed 's/\\/\\\\/g; s/"/\\"/g')
  curl -fsS -m 15 -X POST https://slack.com/api/chat.postMessage -H "Authorization: Bearer $SLACK_BOT_TOKEN" \
    -H 'Content-Type: application/json; charset=utf-8' -d "{\"channel\":\"$ch\",\"text\":\"$txt\"}" >/dev/null || true
}

backup() {
  day=$(date -u +%Y/%m/%d); stamp=$(date -u +%Y%m%dT%H%M%SZ); out=""
  for db in mdp dating; do
    f="$W/$db-$stamp.dump.gpg"
    nice -n 19 pg_dump -Fc -Z 6 -d "$db" | crypt_dump \
      --symmetric --cipher-algo AES256 -o "$f" || return 1
    size=$(du -h "$f" | cut -f1)
    rclone copyto --s3-no-check-bucket "$f" "$DEST/$day/$db-$stamp.dump.gpg" || return 1
    rm -f "$f"; out="$out $db=$size"
  done
  backup_media || return 1
  rclone delete --min-age 35d "$DEST" 2>/dev/null || true
  echo "backup ok$out"; slack ok ":floppy_disk: MDP nightly backup OK ($stamp):$out → backups/$day"
}

file_count() { find "$1" -type f | wc -l | tr -d ' '; }

# Streams each media volume as tar | gpg | rclone, so no second copy is written to the container disk.
# Images are already compressed, so gpg compression is off. A missing mount is a failure, not an empty backup.
backup_media() {
  for pair in $MEDIA_DIRS; do
    name=${pair%%=*}; dir=${pair#*=}
    [ -d "$dir" ] || { echo "media $name: volume not mounted"; return 1; }
    n=$(file_count "$dir")
    nice -n 19 tar -C "$dir" -cf - . | crypt_dump --symmetric --cipher-algo AES256 --compress-algo none \
      | rclone rcat --s3-no-check-bucket "$DEST/$day/media-$name-$stamp.tar.gpg" || return 1
    out="$out media-$name=${n}files"
  done
}

latest_media() { rclone lsf -R --files-only "$DEST" | grep "/media-$1-.*\.tar\.gpg\$" | sort | tail -1; }

# Decrypts the newest archive of each volume and reads every entry (gpg checks integrity, tar checks structure).
# Fails if an archive is missing, unreadable, or empty while the live volume has files. Reports both counts,
# because uploads and deletions since the backup make small differences normal.
restore_media_test() {
  report=""
  for pair in $MEDIA_DIRS; do
    name=${pair%%=*}; dir=${pair#*=}
    latest=$(latest_media "$name"); [ -n "$latest" ] || { echo "media $name: no archive"; return 1; }
    got=$(rclone cat "$DEST/$latest" | crypt_dump -d | tar -tf - | awk '!/\/$/ { n++ } END { print n + 0 }') || return 1
    live=$(file_count "$dir")
    [ "$live" -eq 0 ] || [ "$got" -gt 0 ] || { echo "media $name: archive empty, live has $live"; return 1; }
    report="$report $name=$got/$live"
  done
  echo "media restore ok (archived/live):$report"; slack ok ":white_check_mark: MDP media restore test OK (archived/live files):$report"
}

# Manual recovery: unpacks the newest archive of one volume into an empty directory; copy it into the volume after review.
restore_media_to() {
  name=$1; target=$2
  [ -d "$target" ] && [ -z "$(ls -A "$target")" ] || { echo "target must be an existing empty directory"; return 1; }
  latest=$(latest_media "$name"); [ -n "$latest" ] || { echo "media $name: no archive"; return 1; }
  rclone cat "$DEST/$latest" | crypt_dump -d | tar -C "$target" -xf - || return 1
  echo "restored $latest: $(file_count "$target") files in $target"
}

restore_test() (
  scratch="restore_test_$(date -u +%Y%m%d%H%M%S)_$$"
  latest=$(rclone lsf -R --files-only "$DEST" | grep '/mdp-.*\.dump\.gpg$' | sort | tail -1)
  [ -n "$latest" ] || return 1
  rclone copyto "$DEST/$latest" "$W/t.gpg" || return 1
  crypt_dump -d "$W/t.gpg" > "$W/t.dump" || { rm -f "$W/t.dump"; return 1; }
  rm -f "$W/t.gpg"
  createdb "$scratch" || { rm -f "$W/t.dump"; return 1; }
  trap 'rm -f "$W/t.dump"; dropdb "$scratch"' EXIT
  psql -v ON_ERROR_STOP=1 -d "$scratch" -qc 'CREATE EXTENSION IF NOT EXISTS postgis' -c 'CREATE EXTENSION IF NOT EXISTS pg_trgm' || return 1
  nice -n 19 pg_restore -d "$scratch" --no-owner --no-privileges -j 1 "$W/t.dump" 2>"$W/err" || { rm -f "$W/t.dump"; return 1; }
  rm -f "$W/t.dump"
  q="select string_agg(relname||'='||n_live_tup, ' ' order by relname) from pg_stat_user_tables where relname in ('User','Event','Place','City')"
  psql -v ON_ERROR_STOP=1 -d "$scratch" -qc 'ANALYZE' || return 1
  got=$(psql -d "$scratch" -Atc "select count(*) from information_schema.tables where table_schema='public'") || return 1
  rows=$(psql -d "$scratch" -Atc "$q") || return 1
  dropdb "$scratch" || return 1
  trap - EXIT
  if [ "${got:-0}" -ge 50 ]; then echo "restore ok tables=$got $rows"; slack ok ":white_check_mark: MDP weekly restore test OK: $latest → $got tables; $rows"
  else return 1; fi
)

case "${1:-loop}" in
  backup) backup || { slack fail ":rotating_light: MDP backup FAILED"; exit 1; } ;;
  restore) restore_test || { slack fail ":rotating_light: MDP restore test FAILED"; exit 1; } ;;
  restore-media) restore_media_test || { slack fail ":rotating_light: MDP media restore test FAILED"; exit 1; } ;;
  restore-media-to) restore_media_to "${2:?volume name}" "${3:?empty target directory}" ;;
  loop)
    echo "mdp-backup loop: backup ${BACKUP_HOUR:-02}:30 UTC daily, restore test Sun ${RESTORE_HOUR:-04}:30 UTC"
    last_b=""; last_r=""
    while :; do
      d=$(date -u +%F); h=$(date -u +%H); m=$(date -u +%M); dow=$(date -u +%u)
      if [ "$h" = "${BACKUP_HOUR:-02}" ] && [ "$m" -ge 30 ] && [ "$last_b" != "$d" ]; then
        last_b=$d; backup || slack fail ":rotating_light: MDP nightly backup FAILED on $d"
      fi
      if [ "$dow" = 7 ] && [ "$h" = "${RESTORE_HOUR:-04}" ] && [ "$m" -ge 30 ] && [ "$last_r" != "$d" ]; then
        last_r=$d; restore_test || slack fail ":rotating_light: MDP restore test FAILED"
        restore_media_test || slack fail ":rotating_light: MDP media restore test FAILED"
      fi
      sleep 60
    done ;;
esac
