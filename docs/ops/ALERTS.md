# Alerts, email and cost guards (MDP)

Status as of 2026-12-05. Secrets are named here, never their values. RAP's items were not changed.

## 1. Email: Resend primary, Brevo fallback

Owner decision (2026-12-05): **Resend is the primary sender; Brevo is only the fallback**, because Brevo's free
**300 emails/day** is shared by every sender in that account (it is the account labelled "Remote AI Platform").
Only `contact@` addresses are used: `MAIL_FROM="Meet-Date-Party <contact@meet-date-party.com>"`.

- Code (`src/lib/mail.ts`, commit 6858542, deployed as image `6858542619ca`): `MAIL_MODE=resend` calls
  `sendResendWithFallback`. If Resend fails and `BREVO_API_KEY` is set, Brevo sends instead. `MAIL_MODE=brevo` still
  means Brevo first, then Resend. Tests are in `tests/workos.test.ts`.
- Settings: `MAIL_MODE=resend` and `MAIL_FROM` (contact@) are set in `/opt/mdp/.env` (a `.env.bak.*` backup was taken),
  `.env.production.local`, and Infisical prod `/` and `/render`.
- Test on 2026-12-05: a Resend email from the app container to `contact@meet-date-party.com` landed in the
  Gmail **Inbox** with **SPF pass, DKIM pass (d=meet-date-party.com, s=resend), DMARC pass**.
- **Brevo domain:** `meet-date-party.com` is Authenticated. DNS in the Cloudflare zone: TXT `brevo-code:…` and CNAMEs
  `brevo1/brevo2._domainkey → b1/b2.meet-date-party-com.dkim.brevo.com` (not proxied). SPF and DMARC were not changed.
- **Brevo sender:** `Meet-Date-Party <contact@meet-date-party.com>` was added on 2026-12-05 and verified at once
  (the domain is authenticated). `hello@meet-date-party.com` was deleted. RAP's senders in the same account are
  `contact@remoteaiplatform.com` (added the same day for RAP's 03:00 switch) and the account default
  `Remote AI Platform <the owner's private inbox>` (not published).
- **Reply-To:** every transport (Resend `reply_to`, Brevo `replyTo`, SMTP `replyTo`) sets `MAIL_REPLY_TO`, default
  `contact@meet-date-party.com` (`src/lib/mail.ts`). `MAIL_REPLY_TO` is in `/opt/mdp/.env`, `.env.production.local` and
  Infisical prod `/` and `/render`. Only app and worker were recreated (`up -d --no-deps app worker`).
- **Brevo API key `meet-date-party`: still not created.** Brevo asks for an emailed 6-digit code. Two sends (initial + resend)
  never arrived in the owner's Gmail, not even in Spam or Trash; the only Brevo code email there is from Nov 15. Until the key exists, the
  fallback stays off (`BREVO_API_KEY` unset), and the Brevo fallback test has not been run. To finish: create the key
  (Restricted, Transactional email = All), then set `BREVO_API_KEY` in `/opt/mdp/.env`, Infisical prod `/` and `/render`,
  and `.env.production.local`. Restart only the app. Optionally force one send through Brevo.

## 1a. One address per domain (owner decision 2026-12-05)

Each domain has exactly one address, used for sending and receiving, forwarded to the owner's Gmail. Nothing else
exists: no hello@, support@, no-reply@, notifications@ or catch-all.

| Domain | Address | Inbound route | Senders |
|---|---|---|---|
| meet-date-party.com | `contact@` | Porkbun forwarding (MX fwd1/fwd2.porkbun.com in the Cloudflare zone); Cloudflare Email Routing is off | Resend (domain), Brevo sender `contact@` |
| gokul-raja.com | `contact@` | Porkbun forwarding (Porkbun DNS) | Portfolio Apps Script mails from the owner's Gmail account (MailApp), `OWNER_EMAIL=contact@gokul-raja.com` |
| remoteaiplatform.com | `contact@` | Cloudflare Email Routing, one literal rule; the catch-all is disabled | RAP: Brevo, `EMAIL_FROM_ADDRESS` (RAP Infisical `/render-api`) |

Exception: WorkOS sign-in emails keep WorkOS's default sender (a custom WorkOS email domain costs $99).
Porkbun also lists an unused hosted-email **free trial** for meet-date-party.com ("pending setup", expires 2026-12-19,
does not auto-renew); leave it to expire. A Resend suppression for `contact@remoteaiplatform.com` (an old bounce)
was removed on 2026-12-05.

## 2. Uptime monitoring

- **Uptime Kuma (RAP's instance, VM `127.0.0.1:3001`):** reached with `ssh -L 3001:127.0.0.1:3001` and the admin
  login from RAP's Infisical (`prod /automation`, read only). Added, without touching RAP's 3 monitors or its relay notification:
  group **Meet-Date-Party** with HTTP monitors at a 60 s interval, 3 retries and TLS-expiry alerts: `MDP web` (https://meet-date-party.com/),
  `MDP API health` (/api/health), `MDP admin login` (https://admin.meet-date-party.com/login) and
  `MDP tunnel (www via cloudflared)` (https://www.meet-date-party.com/api/health). Notification
  "MDP Slack #alerts-critical (Meet-Date-Party workspace)" uses `SLACK_WEBHOOK_ALERTS_CRITICAL`. It is not the default and
  applies only to the MDP monitors.
- **UptimeRobot** already has MDP monitors: `meet-date-party.com/`, `meet-date-party.com/api/health`,
  `admin.meet-date-party.com/login` (5 min). It has no `onrender.com` monitors. The "Prod …" monitors belong to RAP.

## 3. Slack incoming webhooks (MDP Alerts app, workspace Meet-Date-Party)

Incoming webhooks were activated on the MDP Alerts app. Webhooks:

| Channel | Secret name | Stored in |
|---|---|---|
| `#costs` | `SLACK_WEBHOOK_COSTS` | `.env.production.local`, Infisical prod `/`, OCI ONS `cost-alerts` |
| `#alerts-critical` | `SLACK_WEBHOOK_ALERTS_CRITICAL` | `.env.production.local`, Infisical prod `/` |

Both were tested with a message.

## 4. CodeRabbit (owner: leave as is)

The GitHub settings page for installation `167373189` asked for GitHub sudo 2FA, so I stopped there. The CodeRabbit
dashboard (Repositories) shows **31 repositories**, including **Meet-Date-Party**, remote-ai-platform,
remote-ai-platform-internal and other personal repos. This looks like "All repositories" scope. Nothing was removed.
`personal-documents` is in scope; the owner may want to exclude it.

## 5. Oracle Cloud cost alerts (Free Tier, Frankfurt; nothing billable enabled)

- **Budget `any-spend-alert`** (root compartment, €1/month). Alert rules, all emailing the owner's private alert inbox:
  - existing: ACTUAL ≥ 1% of budget (= €0.01). Left unchanged
  - new: ACTUAL > €0.01 absolute
  - new: FORECAST > €0.01 absolute
- **Notifications topic `cost-alerts`** (root). Subscriptions:
  - Email the owner's private alert inbox: confirmed
  - Slack (`SLACK_WEBHOOK_COSTS`, MDP `#costs`): confirmed
- **Events rule `budget-alerts-to-cost-alerts`**: Budgets "TriggeredAlert - Create" → topic `cost-alerts`.
  Budget alert rules cannot target a topic directly.
- **Cost Anomaly Detection:** all 5 per-service monitors of the free "OCI default monitor" (NETWORK, COMPUTE,
  BLOCK_STORAGE, OBJECTSTORE, TELEMETRY) now have an email alert subscription (> €1 absolute) to
  the owner's private alert inbox. The console's "existing notification group" picker would not load (its backend call timed out),
  so each monitor got its own group: `cost-anomaly-owner` (NETWORK) and `cost-anomaly-<service>`. The unused
  `cost-alerts-owner` group was deleted. Anomaly groups support email only, so they send no Slack.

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
