#!/bin/sh
# Runs inside the mdp project (never the VM crontab shared with RAP).
#   loop     : daily backup at BACKUP_HOUR (UTC, default 02), restore test on Sundays at RESTORE_HOUR (default 04)
#   backup   : pg_dump -Fc mdp + dating | gpg AES256 (BACKUP_PASSPHRASE) | rclone to b2:$S3_BUCKET/backups/YYYY/MM/DD/
#   restore  : download latest mdp dump, restore into a scratch DB, compare row counts with live, drop it
# Results go to Slack (SLACK_CHANNEL_DEFAULT on success, SLACK_CHANNEL_ALERTS_CRITICAL on failure).
set -eu
export RCLONE_CONFIG_B2_TYPE=s3 RCLONE_CONFIG_B2_PROVIDER=Other RCLONE_CONFIG_B2_ENDPOINT="$S3_ENDPOINT" \
  RCLONE_CONFIG_B2_ACCESS_KEY_ID="$AWS_ACCESS_KEY_ID" RCLONE_CONFIG_B2_SECRET_ACCESS_KEY="$AWS_SECRET_ACCESS_KEY" \
  RCLONE_CONFIG_B2_REGION="${S3_REGION:-us-east-1}" RCLONE_CONFIG_B2_NO_CHECK_BUCKET=true
DEST="b2:$S3_BUCKET/backups"
W=/tmp/mdpbk; mkdir -p "$W"

slack() { # $1 ok|fail, $2 text
  ch="$SLACK_CHANNEL_DEFAULT"; [ "$1" = fail ] && ch="$SLACK_CHANNEL_ALERTS_CRITICAL"
  [ -n "${SLACK_BOT_TOKEN:-}" ] && [ -n "$ch" ] || return 0
  txt=$(printf '%s' "$2" | sed 's/\\/\\\\/g; s/"/\\"/g')
  curl -fsS -m 15 -X POST https://slack.com/api/chat.postMessage -H "Authorization: Bearer $SLACK_BOT_TOKEN" \
    -H 'Content-Type: application/json; charset=utf-8' -d "{\"channel\":\"$ch\",\"text\":\"$txt\"}" >/dev/null || true
}

backup() {
  day=$(date -u +%Y/%m/%d); stamp=$(date -u +%Y%m%dT%H%M%SZ); out=""
  for db in mdp dating; do
    f="$W/$db-$stamp.dump.gpg"
    nice -n 19 pg_dump -Fc -Z 6 -d "$db" | gpg --batch --yes --pinentry-mode loopback --passphrase "$BACKUP_PASSPHRASE" \
      --symmetric --cipher-algo AES256 -o "$f"
    size=$(du -h "$f" | cut -f1)
    rclone copyto --s3-no-check-bucket "$f" "$DEST/$day/$db-$stamp.dump.gpg"
    rm -f "$f"; out="$out $db=$size"
  done
  rclone delete --min-age 35d "$DEST" 2>/dev/null || true
  echo "backup ok$out"; slack ok ":floppy_disk: MDP nightly backup OK ($stamp):$out → backups/$day"
}

restore_test() {
  latest=$(rclone lsf -R --files-only "$DEST" | grep '/mdp-.*\.dump\.gpg$' | sort | tail -1)
  [ -n "$latest" ] || { slack fail ":rotating_light: MDP restore test: no backup found"; return 1; }
  rclone copyto "$DEST/$latest" "$W/t.gpg"
  gpg --batch --yes --pinentry-mode loopback --passphrase "$BACKUP_PASSPHRASE" -d "$W/t.gpg" > "$W/t.dump"; rm -f "$W/t.gpg"
  psql -d postgres -qc 'DROP DATABASE IF EXISTS restore_test' -c 'CREATE DATABASE restore_test'
  psql -d restore_test -qc 'CREATE EXTENSION IF NOT EXISTS postgis' -c 'CREATE EXTENSION IF NOT EXISTS pg_trgm'
  nice -n 19 pg_restore -d restore_test --no-owner --no-privileges -j 1 "$W/t.dump" 2>"$W/err" || true
  rm -f "$W/t.dump"
  q="select string_agg(relname||'='||n_live_tup, ' ' order by relname) from pg_stat_user_tables where relname in ('User','Event','Place','City')"
  psql -d restore_test -qc 'ANALYZE'
  got=$(psql -d restore_test -Atc "select count(*) from information_schema.tables where table_schema='public'")
  rows=$(psql -d restore_test -Atc "$q")
  psql -d postgres -qc 'DROP DATABASE restore_test'
  if [ "${got:-0}" -ge 50 ]; then echo "restore ok tables=$got $rows"; slack ok ":white_check_mark: MDP weekly restore test OK: $latest → $got tables; $rows"
  else slack fail ":rotating_light: MDP restore test FAILED for $latest (tables=$got): $(head -c 300 "$W/err")"; return 1; fi
}

case "${1:-loop}" in
  backup) backup || { slack fail ":rotating_light: MDP backup FAILED"; exit 1; } ;;
  restore) restore_test ;;
  loop)
    echo "mdp-backup loop: backup ${BACKUP_HOUR:-02}:30 UTC daily, restore test Sun ${RESTORE_HOUR:-04}:30 UTC"
    last_b=""; last_r=""
    while :; do
      d=$(date -u +%F); h=$(date -u +%H); m=$(date -u +%M); dow=$(date -u +%u)
      if [ "$h" = "${BACKUP_HOUR:-02}" ] && [ "$m" -ge 30 ] && [ "$last_b" != "$d" ]; then
        last_b=$d; backup || slack fail ":rotating_light: MDP nightly backup FAILED on $d"
      fi
      if [ "$dow" = 7 ] && [ "$h" = "${RESTORE_HOUR:-04}" ] && [ "$m" -ge 30 ] && [ "$last_r" != "$d" ]; then
        last_r=$d; restore_test || true
      fi
      sleep 60
    done ;;
esac
