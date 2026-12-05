# Alerts, email and cost guards (MDP)

Status as of 2026-12-05. Secrets are named here, never their values. RAP's items were not changed.

## 1. Brevo (transactional email)

MDP lives as a **separate sender domain inside the existing Brevo account** (the account is labelled
"Remote AI Platform"). RAP's domain, sender and key were not changed.

| Item | State |
|---|---|
| Domain `meet-date-party.com` | Added and **Authenticated** (manual setup, no branded subdomain) |
| DNS (Cloudflare zone) | `TXT @ "brevo-code:…"`, `CNAME brevo1._domainkey → b1.meet-date-party-com.dkim.brevo.com`, `CNAME brevo2._domainkey → b2.meet-date-party-com.dkim.brevo.com` (DNS only, not proxied) |
| SPF / DMARC | Unchanged. Brevo did not ask for an SPF include (DMARC aligns via the Brevo DKIM CNAMEs). Existing `_dmarc` already satisfied Brevo's check |
| Sender | `Meet-Date-Party <hello@meet-date-party.com>`: Verified |
| API key `meet-date-party` | **Not created.** Brevo asked for a "Verify it's you" code; stopped by rule |
| Free limit | **300 emails/day**, shared by every sender in this account (RAP + MDP) |

To finish (owner): Brevo → Settings → SMTP & API → Generate API key, name `meet-date-party`,
Restricted, Transactional email = All, then complete the code prompt. Then set
`BREVO_API_KEY`, `MAIL_MODE=brevo` and `MAIL_FROM="Meet-Date-Party <hello@meet-date-party.com>"` in
`.env.production.local`, Infisical `meet-date-party` prod `/`, and `/opt/mdp/.env` (back it up first).
Restart only the app (see VM.md) after checking that no migration is running. Then send a contact-form
email to `contact@meet-date-party.com` and check that Gmail shows spf/dkim/dmarc=pass.
`src/lib/mail.ts` falls back to Resend if Brevo fails.

## 2. Uptime monitoring

- **Uptime Kuma (RAP's, on the VM at `127.0.0.1:3001`):** reached through
  `ssh -L 3001:127.0.0.1:3001`, but Chrome had no Kuma session (login form on both `localhost` and
  `127.0.0.1`). **Not done**; stopped by the new-login rule. To finish: sign in, create group
  "Meet-Date-Party" with HTTP monitors for `https://meet-date-party.com/`, `/api/health`,
  `https://admin.meet-date-party.com/login` (the tunnel is covered by these, because all three go through it).
  Add a Slack notification using `SLACK_WEBHOOK_ALERTS_CRITICAL` (MDP workspace). Never pick RAP's relay.
- **UptimeRobot** already has MDP monitors: `meet-date-party.com/`, `meet-date-party.com/api/health`,
  `admin.meet-date-party.com/login` (5 min). It has no `onrender.com` monitors. The "Prod …" monitors belong to RAP.

## 3. Slack incoming webhooks (MDP Alerts app, workspace Meet-Date-Party)

Incoming webhooks were activated on app `A0CPRADRYR2`. Webhooks:

| Channel | Secret name | Stored in |
|---|---|---|
| `#costs` | `SLACK_WEBHOOK_COSTS` | `.env.production.local`, Infisical prod `/`, OCI ONS `cost-alerts` |
| `#alerts-critical` | `SLACK_WEBHOOK_ALERTS_CRITICAL` | `.env.production.local`, Infisical prod `/` |

Both were tested with a message.

## 4. CodeRabbit

The GitHub settings page for installation `167373189` asked for GitHub sudo 2FA, so I stopped there. The CodeRabbit
dashboard (Repositories) shows **31 repositories**, including **Meet-Date-Party**, remote-ai-platform,
remote-ai-platform-internal and other personal repos. This looks like "All repositories" scope. Nothing was removed.
`personal-documents` is in scope; the owner may want to exclude it.

## 5. Oracle Cloud cost alerts (Free Tier, Frankfurt; nothing billable enabled)

- **Budget `any-spend-alert`** (root compartment, €1/month). Alert rules, all emailing `contact@meet-date-party.com`:
  - existing: ACTUAL ≥ 1% of budget (= €0.01). Left unchanged
  - new: ACTUAL > €0.01 absolute
  - new: FORECAST > €0.01 absolute
- **Notifications topic `cost-alerts`** (root). Subscriptions:
  - Email `contact@meet-date-party.com`: confirmed
  - Slack (`SLACK_WEBHOOK_COSTS`, MDP `#costs`): confirmed
- **Events rule `budget-alerts-to-cost-alerts`**: Budgets "TriggeredAlert - Create" → topic `cost-alerts`.
  Budget alert rules cannot target a topic directly.
- **Cost Anomaly Detection:** the free "OCI default monitor" has per-service monitors. **NETWORK** has an
  alert subscription (> €1, notification group `cost-anomaly-owner`, email). A spare group
  `cost-alerts-owner` also exists. The console could not list existing groups for the other monitors
  (COMPUTE, BLOCK_STORAGE, OBJECTSTORE, TELEMETRY). To finish: on each one, open Actions → Add alert subscription →
  existing group `cost-anomaly-owner`. Anomaly groups support email only, so they send no Slack.

## 6. Render clean-up (after the Render service was deleted)

- Infisical sync `mdp-render-prod` has been deleted. "Remove synced secrets" was left off, so all secrets in Infisical are kept.
- `MDP_BACKUP_PASSPHRASE` is stored in Infisical prod `/` (taken from `.local/mdp-backup-passphrase`).
- Google OAuth client `meet-date-party-web` has redirect URIs for meet-date-party.com and WorkOS only, with no onrender.com.
- Entra app `8c516969-…` has redirect URIs for meet-date-party.com and WorkOS only, with no onrender.com.
- UptimeRobot has no onrender.com monitors.
- Cloudflare DNS record `vm.meet-date-party.com` (tunnel CNAME) was deleted. It was not served: HTTPS to it failed
  while apex, `www` and `admin` returned 200 through the same tunnel.

## 7. Phone push for Slack

Do this in each workspace: **Meet-Date-Party**, and RAP's workspace if you use one.

1. Install the Slack app (iOS/Android) and sign in to the workspace (tap **+ Add a workspace** for the second one).
2. Join `#costs` and `#alerts-critical` if you have not already.
3. Phone settings: allow notifications for Slack (iOS: Settings → Notifications → Slack → Allow, Lock Screen,
   Banners, Sounds; Android: Settings → Apps → Slack → Notifications → on).
4. Slack app → **You** → **Notifications**: set "Notify me about" to at least *Direct messages, mentions & keywords*,
   and turn **off** "Only send notifications when I'm inactive on desktop" (or set the delay to "Immediately").
5. Open `#costs` → channel name → **Notifications** → **All new messages** (do the same for `#alerts-critical`).
   Webhook posts do not @mention you, so this per-channel setting is what makes them push.
6. Check that Do Not Disturb / notification schedule (You → Pause notifications / Notification schedule) is off or
   allows these hours. Optionally, on iOS set Slack as a Focus exception.
7. Test: run `curl -X POST -H 'Content-type: application/json' --data '{"text":"push test"}' "$SLACK_WEBHOOK_COSTS"`
   with the phone locked.
