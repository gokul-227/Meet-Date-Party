#!/usr/bin/env bash
# Post one line to Slack with chat.postMessage (bot token, same as Remote AI Platform's infra/ops/slack-notify.sh).
#   ops/slack-notify.sh "text"
# Reads SLACK_BOT_TOKEN and SLACK_CHANNEL (else SLACK_CHANNEL_DEPLOYS, else SLACK_CHANNEL_DEFAULT) from the
# environment, falling back to $MDP_ENV_FILE (default /opt/mdp/.env). Silently skips when unconfigured, when
# SLACK_OPS_ENABLED is false (kill switch) or SLACK_DRY_RUN is true, and never fails the caller. Never prints the token.
set -u
text="${1:-}"
envfile="${MDP_ENV_FILE:-/opt/mdp/.env}"
fromfile() { [ -r "$envfile" ] && grep -E "^$1=" "$envfile" | tail -n1 | cut -d= -f2- | sed -e 's/^"//' -e 's/"$//' || true; }
enabled="${SLACK_OPS_ENABLED:-$(fromfile SLACK_OPS_ENABLED)}"
dry="${SLACK_DRY_RUN:-$(fromfile SLACK_DRY_RUN)}"
case "${enabled:-true}" in [Ff]alse|0|[Nn]o|[Oo]ff) echo "slack-notify: suppressed"; exit 0 ;; esac
case "${dry:-false}" in [Tt]rue|1|[Yy]es|[Oo]n) echo "slack-notify: dry run, not posted"; exit 0 ;; esac
token="${SLACK_BOT_TOKEN:-$(fromfile SLACK_BOT_TOKEN)}"
channel="${SLACK_CHANNEL:-${SLACK_CHANNEL_DEPLOYS:-$(fromfile SLACK_CHANNEL_DEPLOYS)}}"
[ -z "$channel" ] && channel="${SLACK_CHANNEL_DEFAULT:-$(fromfile SLACK_CHANNEL_DEFAULT)}"
if [ -z "$token" ] || [ -z "$channel" ] || [ -z "$text" ]; then
  echo "slack-notify: not configured, skipped"
  exit 0
fi
payload=$(python3 -c 'import json,sys; print(json.dumps({"channel": sys.argv[1], "text": sys.argv[2], "unfurl_links": False}))' "$channel" "$text" 2>/dev/null) || exit 0
res=$(curl -sS --max-time 10 -X POST https://slack.com/api/chat.postMessage \
  -H "Authorization: Bearer ${token}" \
  -H "Content-Type: application/json; charset=utf-8" \
  --data "$payload" 2>/dev/null || true)
case "$res" in
  *'"ok":true'*) echo "slack-notify: posted" ;;
  *) echo "slack-notify: not posted" ;;
esac
exit 0
