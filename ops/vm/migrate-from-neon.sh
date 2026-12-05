#!/usr/bin/env bash
# One-off (2026-12-05): move MDP's databases from Neon to the mdp-db container. Run ON THE VM in /opt/mdp.
#   ./migrate-from-neon.sh freeze   # Neon -> default_transaction_read_only=on (the write freeze; also the fallback state)
#   ./migrate-from-neon.sh copy     # pg_dump Neon (neondb + dating) | pg_restore into mdp-db (mdp + dating), as role mdp
#   ./migrate-from-neon.sh verify   # exact row counts per table, Neon vs VM; non-zero exit on any mismatch
#   ./migrate-from-neon.sh unfreeze # Neon writable again (only for a rollback to Neon)
# Neon URLs are read from /opt/mdp/.env (DATABASE_URL, DATING_DATABASE_URL); nothing secret is printed.
set -euo pipefail
cd /opt/mdp
NEON_MAIN=$(grep '^DATABASE_URL=' .env | cut -d= -f2-)
NEON_DATING=$(grep '^DATING_DATABASE_URL=' .env | cut -d= -f2-)
dbname() { python3 -c 'import sys,urllib.parse as u;print(u.urlparse(sys.argv[1]).path.lstrip("/"))' "$1"; }
pg() { docker exec -i -e U="$1" mdp-db-1 sh -c "$2"; }
tables_sql="select table_name from information_schema.tables where table_schema='public' and table_type='BASE TABLE' and table_name<>'spatial_ref_sys' order by 1"

case "${1:-}" in
  freeze|unfreeze)
    v=on; [ "$1" = unfreeze ] && v=off
    for U in "$NEON_MAIN" "$NEON_DATING"; do
      d=$(dbname "$U"); pg "$U" "psql \"\$U\" -qc 'ALTER DATABASE \"$d\" SET default_transaction_read_only = $v'"; echo "neon $d read_only=$v"
    done ;;
  copy)
    for pair in "$NEON_MAIN:mdp" "$NEON_DATING:dating"; do
      U="${pair%:*}"; T="${pair##*:}"
      t0=$(date +%s)
      pg "$U" "pg_dump \"\$U\" -Fc --no-owner --no-privileges -f /tmp/$T.dump"
      # Neon adds per-column "SET (pg_attver=...)" options that vanilla Postgres rejects: restore as plain SQL
      # without them, as role mdp, stopping on the first real error. Extensions already exist (created by postgres).
      # spatial_ref_sys data belongs to the PostGIS extension (already populated, owned by postgres): skip it.
      docker exec mdp-db-1 sh -c "pg_restore -l /tmp/$T.dump | grep -v 'TABLE DATA public spatial_ref_sys' > /tmp/$T.list && \
        pg_restore -L /tmp/$T.list --no-owner --no-privileges --no-comments -f - /tmp/$T.dump \
        | grep -v 'SET (pg_attver=' | grep -v '^CREATE EXTENSION' \
        | (echo 'SET ROLE mdp;'; cat) | psql -U postgres -d $T -q -v ON_ERROR_STOP=1 >/dev/null"
      docker exec mdp-db-1 rm -f /tmp/$T.dump
      docker exec mdp-db-1 psql -U postgres -d "$T" -qc "ANALYZE"
      echo "copied $T in $(( $(date +%s) - t0 ))s"
    done ;;
  verify)
    bad=0
    for pair in "$NEON_MAIN:mdp" "$NEON_DATING:dating"; do
      U="${pair%:*}"; T="${pair##*:}"
      for t in $(pg "$U" "psql \"\$U\" -Atc \"$tables_sql\""); do
        a=$(pg "$U" "psql \"\$U\" -Atc 'select count(*) from \"$t\"'")
        b=$(docker exec mdp-db-1 psql -U postgres -d "$T" -Atc "select count(*) from \"$t\"" 2>/dev/null || echo missing)
        [ "$a" = "$b" ] || { echo "MISMATCH $T.$t neon=$a vm=$b"; bad=1; }
        echo "$T.$t $a $b"
      done
    done > /tmp/mdp-verify.txt
    grep MISMATCH /tmp/mdp-verify.txt || true
    echo "tables checked: $(grep -vc MISMATCH /tmp/mdp-verify.txt); rows neon=$(awk '!/MISMATCH/{s+=$2}END{print s}' /tmp/mdp-verify.txt) vm=$(awk '!/MISMATCH/{s+=$3}END{print s}' /tmp/mdp-verify.txt)"
    exit $bad ;;
  *) echo "usage: $0 freeze|copy|verify|unfreeze" >&2; exit 2 ;;
esac
