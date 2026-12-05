# Secrets, edge and deploy pipeline

MDP copies Remote AI Platform's (RAP) setup but runs on its own resources. Do not touch anything that belongs to RAP:
its Infisical project `237deba5…`, the `remoteaiplatform.com` Cloudflare zone, its VM, its repo or its Slack.

## 1. Infisical (source of truth for secrets)

- Project: **meet-date-party** (`86206403-4e3f-4526-b5c4-3f4e1681b024`) in the owner's Infisical org. It has the environments dev, staging and prod; only prod is used.
- `prod /`: every key from the git-ignored `.env.production.local`. This is the owner and ops key set: provider keys, Cloudflare tokens and Slack channel ids.
- `prod /render`: the exact runtime env of the Render service `srv-dc9fmkc0916s73aqf3h0`, with Render's variable names (33 keys when the sync was set up, value-for-value identical).
- **Secret sync `mdp-render-prod`** (`/render` → Render service env, app connection `mdp-render`):
  - auto-sync is ON, so editing a secret in `/render` pushes it to Render;
  - initial behaviour: *import, prioritise destination*;
  - **`disableSecretDeletion: true`**, so the sync never deletes a Render var that is missing from Infisical.
  - Before the sync was enabled, the key names were diffed (names only). Render had 18 names that the raw env file does not have (for example `DATABASE_URL`, `STRIPE_SECRET_KEY` and `RESEND_API_KEY`), so `/render` was filled from Render first. After the first sync Render still had 33 vars and none of them changed.
- Changing a secret: edit it in Infisical `prod /render` (the runtime value). Render then needs a redeploy or restart to pick it up. Keep `/` in step if the same value lives there under another name, for example `RESEND_KEY` and `RESEND_API_KEY`, or `NEON_URL` and `DATABASE_URL`.
- Mail identity (2026-12-05): `MAIL_FROM="Meet-Date-Party <contact@meet-date-party.com>"` and `MAIL_REPLY_TO=contact@meet-date-party.com` in prod `/` and `/render`, `.env.production.local` and `/opt/mdp/.env`. contact@ is the only address on the domain (ALERTS.md §1a).
- Never paste secret values into chat, commits or logs. Scripts read `.env.production.local` and send the values without printing them.

## 2. Cloudflare in front of Render

- Zone **meet-date-party.com**: Free plan, account `7d68e848…`, zone id `388aa1d81e105c2a9be312402de5cbd0`. Nameservers `ariella.ns.cloudflare.com` and `hugh.ns.cloudflare.com`, set at Porkbun on 2026-12-05.
- Rollback: at Porkbun → Domain Management → meet-date-party.com → NS → restore `curitiba`, `fortaleza`, `maceio` and `salvador` `.ns.porkbun.com`. Porkbun's own DNS records were left as they were.
- DNS records:

| Name | Type | Value | Proxy |
|---|---|---|---|
| `@` | CNAME (flattened) | meet-date-party.onrender.com | proxied |
| www, admin | CNAME | meet-date-party.onrender.com | proxied |
| send | CNAME | send.forge.rmta.net (Resend MAIL FROM: bounce MX and SPF) | **DNS-only** |
| resend._domainkey | TXT | Resend DKIM | – |
| _dmarc | TXT | `v=DMARC1; p=none; …` | – |
| `@` | TXT | SPF `include:_spf.porkbun.com`, google-site-verification (GSC) | – |
| `@` | MX | fwd1/fwd2.porkbun.com (Porkbun email forwarding; the only forward is `contact@` → owner Gmail, see ALERTS.md §1a) | – |
| _acme-challenge | TXT ×2 | Render certificate DCV | – |

- TLS: SSL mode **Full (strict)**, Always Use HTTPS on, minimum TLS 1.2. Render origin certificates are valid. All three Render custom domains still showed `verified` after the switch.
- Render and Cloudflare: the Render origin is itself served through Cloudflare (Cloudflare for SaaS), so proxied records work Cloudflare-to-Cloudflare. Render renews certificates through HTTP validation, which passes through the proxy, and through the `_acme-challenge` TXT records. **If Render ever reports a domain as unverified or a certificate as failing, set that record to DNS-only (grey cloud) until Render re-issues the certificate, then turn the proxy back on.**
- Cache rules (`ops/cloudflare/cache-rules.json`, phase `http_request_cache_settings`). In cache rules the last matching rule wins:
  1. `/_next/static/*`: cached, edge TTL 30 days.
  2. `/og/*`: cached, respects the origin's `s-maxage`.
  3. Static extensions (images, fonts, css, js): cached, respects the origin.
  4. **Bypass**: `/api/*`, the `admin.` host, `/auth*`, `/account*`, `/dating*`, and any request with a `*session*` cookie (`fo_session`) except static asset paths.
- WAF: the Cloudflare **Free Managed Ruleset** is deployed. Googlebot, Bingbot and curl all got 200 after it was deployed.
- **Bot Fight Mode is OFF on purpose.** On the Free plan it cannot be bypassed with skip rules, and it can challenge the `mdp-job-cron` Worker's subrequests and UptimeRobot.
- Turnstile: not wired in. It is optional for the signup and login forms later; it needs a site key and secret key plus server-side verification.
- API tokens, stored in `.env.production.local` and Infisical `/`:
  - `CLOUDFLARE_ZONE_API_TOKEN`: only the meet-date-party.com zone, with DNS edit, Zone Settings, WAF, Firewall, Bot Management, Cache Rules, Cache Purge and SSL.
  - `CLOUDFLARE_WORKERS_API_TOKEN`: Workers Scripts:Edit only.

### Worker `mdp-job-cron`

- The code is `ops/cloudflare/mdp-job-cron/worker.js`. Deploy it with the API, keeping the `JOB_SECRET` binding:

  ```sh
  curl -X PUT -H "Authorization: Bearer $CLOUDFLARE_WORKERS_API_TOKEN" \
    https://api.cloudflare.com/client/v4/accounts/$CLOUDFLARE_ACCOUNT_ID/workers/scripts/mdp-job-cron \
    -F 'metadata={"main_module":"worker.js","compatibility_date":"2026-12-04","keep_bindings":["secret_text"]};type=application/json' \
    -F 'worker.js=@ops/cloudflare/mdp-job-cron/worker.js;type=application/javascript+module'
  ```

- Crons: `0 */2 * * *` runs the jobs, and `*/10 * * * *` keeps the service warm and runs the hourly health check.
- Slack alerts are a no-op until the `SLACK_BOT_TOKEN` secret and the `SLACK_CHANNEL` text binding are added to the Worker.

## 3. CI/deploy (GitHub Actions, enabled 2026-12-05; repo is private)

- No cron schedules in any workflow, by policy. Actions is used only for CI and deploys. Free private-repo budget: 2000 min/month; CI uses `concurrency: cancel-in-progress` (deploys queue instead, so a running deploy is never cut off), npm and buildx (`type=gha`) caches, CI runs only on pushes to main and on PRs, and the amd64 docker smoke job only on PRs.
- CI: `.github/workflows/ci.yml` (lint, typecheck, vitest with PostGIS/Postgres services, build). Its check name is required on `main` by branch protection.
- Deploy: `.github/workflows/deploy.yml` runs on `workflow_run` after CI succeeded on a push to main (only for the commit still at the tip), or by manual dispatch. It builds `linux/arm64` with buildx + QEMU on `ubuntu-latest` (arm64 hosted runners are not free for private repos), pushes `ghcr.io/gokul-227/meet-date-party:<sha12>` (private package), SSHes to the VM with the deploy key and polls `/api/version` for the SHA (baked in as `GIT_SHA` build arg), then posts to Slack `#deploys`.
- Deploy key: ed25519 `mdp-ci-deploy`, private half in `.local/mdp-ci-deploy` (git-ignored) and GitHub secret `VM_DEPLOY_SSH_KEY`. In opc's `authorized_keys` it is `command="/opt/mdp/deploy-from-ci.sh",restrict`, so it can do nothing except: read a 12-hex tag from the SSH command, read the job's short-lived `GITHUB_TOKEN` from stdin, pull that GHCR image with a throwaway docker config, retag it and `up -d --no-deps app worker`. Any other command is refused. Source: `ops/vm/deploy-from-ci.sh`.
- Branch protection / rulesets on `main`: **not available** on a private repo without GitHub Pro (API 403, 2026-12-05). Intended settings, to apply if the repo gets Pro: require check `verify`, block force-push and deletion, admins bypass, no reviews.
- GitHub secrets (set with `gh secret set`, never printed): `VM_DEPLOY_SSH_KEY`, `VM_KNOWN_HOSTS` (ed25519 host key, fingerprint `SHA256:kuXcZyXf…`), `VM_HOST`, `SLACK_BOT_TOKEN`, `SLACK_CHANNEL_DEPLOYS`.

## 4. Rotation log

- 2026-12-05 (secrets seen in agent logs): `JOB_SECRET` rotated (VM, Worker, env, Infisical); `CLOUDFLARE_WORKERS_API_TOKEN` (`mdp-workers-scripts-edit`), `CLOUDFLARE_ZONE_API_TOKEN` (`mdp-zone-setup`) and `CLOUDFLARE_AI_API_TOKEN` (`mdp-workers-ai-covers`) rolled; `mdp-vm-tunnel-edit` deleted (setup only); Render key `mdp-deploy-agent` revoked, `~/.render/cli.yaml` deleted, `RENDER_API_KEY` removed. New Slack webhooks created for `#costs` and `#alerts-critical` and stored in env + Infisical. Pipeline verified 2026-12-05: run 47557705754 deployed `af6bd08` end to end (`/api/version` matched, Slack posted). **Pending (owner):** point OCI ONS `cost-alerts` and Uptime Kuma's MDP notification at the new webhooks, then delete the two old webhook rows (Slack app > Incoming Webhooks; the old ones are the earlier-dated rows). SeatGeek client secret not regenerated (needs owner login; MDP uses only the client id). Tunnel run token not rotated (not known to be exposed).
- 2026-12-05 (evening), leftovers from the line above:
  - **Done:** OCI ONS `cost-alerts` now has a Slack-protocol subscription on the new `SLACK_WEBHOOK_COSTS` (hook `B0CPNCFBC3D`). It was confirmed through the ConfirmationURL posted in `#costs` and is Active. The old Slack subscription (`B0CPWG3EJ5A`) was deleted; the email subscription was kept. Events rule `budget-alerts-to-cost-alerts` still targets the same topic. Anomaly-monitor groups are email-only, as before (ALERTS.md §5).
  - **Done:** Uptime Kuma notification "MDP Slack #alerts-critical (Meet-Date-Party workspace)" (id 2) now uses the new `SLACK_WEBHOOK_ALERTS_CRITICAL` (hook `B0CPD859MU7`). It was saved through the Kuma socket API (login from RAP Infisical prod `/automation`, read only, never printed), and the test send succeeded. RAP's relay notification (id 1) and its monitors were not touched. The tunnel is closed.
  - **Done:** Slack app MDP Alerts (`A0CPRADRYR2`) > Incoming Webhooks: the old rows `B0CPWG3EJ5A` (#costs) and `B0CQM63LQC8` (#alerts-critical) were removed. Only `B0CPNCFBC3D` (#costs) and `B0CPD859MU7` (#alerts-critical) remain, and both returned `ok` to a test post.
  - **Blocked (owner):** the SeatGeek client secret was not regenerated, because seatgeek.com/account/develop shows a DataDome CAPTCHA. MDP uses only `SEATGEEK_CLIENT_ID`. To finish: regenerate the secret, then store it as `SEATGEEK_CLIENT_SECRET` in `.env.production.local` and Infisical prod `/`.
  - **Blocked (owner), GitHub `gokul-227` clean-up:** revoking the one other web session (Safari on iOS iPhone, Berlin, Dec 4) asked for sudo mode (2FA code, passkey or GitHub Mobile), so nothing was changed on GitHub. Read-only review:
    - Classic PATs: none. Fine-grained PATs: `rap-security-watch (read-only)`, which is RAP's.
    - SSH keys: none. GPG keys: none.
    - Authorized OAuth apps: coderabbitai, GitHub CLI and GitHub iOS.
    - Installed GitHub Apps: Aikido PR Checks, Aikido Security, AWS Connector for GitHub, ChatGPT Codex Connector, Claude, coderabbitai, Cursor, GitGuardian, Infisical App Connection (US), lovable.dev, Northflank Cloud, Render, Sentry and Slack. Claude, Cursor, Infisical and Slack each have a pending permission-update request.
    - The "Authorized GitHub Apps" tab needs sudo and was not reviewed.
    - Owner to do: revoke the stale web session; review the Authorized GitHub Apps tab; decide on the AWS Connector, Northflank and lovable.dev installs if they are no longer used.
