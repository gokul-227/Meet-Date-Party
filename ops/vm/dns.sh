#!/usr/bin/env bash
# Switch apex, www and admin between the VM tunnel and Render. Uses CLOUDFLARE_ZONE_API_TOKEN from
# .env.production.local (never printed). Records stay proxied (orange cloud).
#   ops/vm/dns.sh tunnel | render
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
set -a; . "$ROOT/.env.production.local"; set +a
TUNNEL_ID="${TUNNEL_ID:?set TUNNEL_ID (the mdp-vm Cloudflare tunnel id) in .env.production.local}"
case "${1:-}" in
  tunnel) TARGET="$TUNNEL_ID.cfargotunnel.com" ;;
  render) TARGET="${RENDER_ORIGIN_HOST:?configure private Render origin}" ;;
  *) echo "usage: $0 tunnel|render" >&2; exit 2 ;;
esac
API="https://api.cloudflare.com/client/v4/zones/$CLOUDFLARE_ZONE_ID/dns_records"
AUTH=(-H "Authorization: Bearer $CLOUDFLARE_ZONE_API_TOKEN" -H "Content-Type: application/json")
for NAME in meet-date-party.com www.meet-date-party.com admin.meet-date-party.com; do
  ID=$(curl -fsS "${AUTH[@]}" "$API?type=CNAME&name=$NAME" | python3 -I -c 'import json,sys;r=json.load(sys.stdin)["result"];print(r[0]["id"] if r else "")')
  [ -n "$ID" ] || { echo "no CNAME for $NAME" >&2; exit 1; }
  curl -fsS -X PATCH "${AUTH[@]}" "$API/$ID" -d "$(python3 -I -c 'import json,sys; print(json.dumps(dict(content=sys.argv[1],proxied=True)))' "$TARGET")" \
    | python3 -I -c "import json,sys;d=json.load(sys.stdin);sys.exit(0 if d['success'] else 'DNS update failed')"
done
