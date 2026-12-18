#!/usr/bin/env bash
# Write /opt/mdp/.env (app runtime) and /opt/mdp/tunnel.env (cloudflared token) on the VM, chmod 600, owner opc.
# Source of truth: the Render service env (= Infisical prod /render). Values are piped over ssh, never printed.
#   ops/vm/write-env.sh <runtime.env> <tunnel-run-token-file>
set -euo pipefail
VM="${VM:?set VM=user@host (kept out of the public repo)}"; KEY="${VM_SSH_KEY_FILE:-$HOME/.ssh/oci_rap}"
ENV_SRC="${1:?runtime env file}"; TOK="${2:?tunnel token file}"
ssh -i "$KEY" "$VM" 'sudo mkdir -p /opt/mdp && sudo chown opc:opc /opt/mdp && chmod 700 /opt/mdp'
# Drop vars the compose file sets itself; force the public URLs.
grep -vE '^(HOST|PORT|DATING_PORT|NODE_ENV|NODE_OPTIONS|APP_URL|ADMIN_HOST)=' "$ENV_SRC" \
  | { cat; echo "APP_URL=https://meet-date-party.com"; echo "ADMIN_HOST=admin.meet-date-party.com"; } \
  | ssh -i "$KEY" "$VM" 'umask 077; cat > /opt/mdp/.env'
{ printf 'TUNNEL_TOKEN='; cat "$TOK"; echo; } | ssh -i "$KEY" "$VM" 'umask 077; cat > /opt/mdp/tunnel.env'
ssh -i "$KEY" "$VM" 'chmod 600 /opt/mdp/.env /opt/mdp/tunnel.env; ls -l /opt/mdp/*.env | awk "{print \$1,\$3,\$NF}"; wc -l < /opt/mdp/.env'
