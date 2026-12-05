# MDP accounts setup (owner checklist)

Date: 2026-12-04. Based on a read-only review of `remote-ai-platform` (RAP) and this repo (`.env.example`, `ops/deploy/*`, `docs/ops/*`).

Owner decisions this doc follows:

- MDP gets **new, separate accounts** that mirror RAP's stack. Everything on a **$0 free tier**. No upgrades, no paid add-ons.
- Domain `meet-date-party.com` is registered at **Porkbun**.
- Owner lives in Berlin, so use EU regions (Frankfurt) where there is a choice.
- MDP **reuses RAP's existing Stripe account** (the owner's choice).
- Secrets are never pasted into chat, tickets or commits. Every secret goes straight into the MDP Infisical project.

Free-tier figures were checked against the providers' public pricing pages in late 2026, but providers change them. Check the pricing page again on the day you sign up.

## Read this first: Oracle allows one Always Free account per person

Oracle's terms allow **one Free Tier (Always Free) account per person**. Oracle checks the name, address, phone number and payment card, not only the email. If you open a second account with a **different email but the same identity, card or phone**, Oracle may reject the signup, or later **terminate the new account, and it may also act on the existing RAP account**. RAP's VM lives in that existing account.

What this means:

- A second Oracle account in your own name is **not safe**. It puts RAP at risk. We do not recommend it.
- The safe options are:
  1. **Recommended if you want separate accounts:** put MDP compute in a different free provider, or in an Oracle account that truly belongs to someone else (for example a business partner who signs up with their own name, card and phone and gives you access as a user). An account opened "in someone's name" but run and paid for by you is still a risk.
  2. Keep MDP inside the **existing** Oracle tenancy. RAP already uses the whole A1 allowance (4 OCPU, about 22 of 24 GB), so this means co-hosting on the RAP VM (see `HOSTING_OPTIONS.md`, option C) and accepts some risk to RAP.
- Step 1 below assumes you have an Oracle account that is legitimately separate. If you do not, stop at step 1 and decide (gate G1 in `RUNBOOK.md`).

## 1. Service inventory

"New" means a new MDP account. "Reuse" means MDP uses RAP's account.

| Service | What RAP uses it for | Does MDP need it? | Free tier (check on signup day) | Account for MDP |
|---|---|---|---|---|
| **Oracle Cloud (OCI)** | Production VM: A1 arm64 Ubuntu, 4 OCPU / about 22 GB, runs compose `rap-prod` (Postgres, Redis, API, worker, Caddy) | Yes: the VM for `ops/deploy/docker-compose.prod.yml` (Postgres+PostGIS, dating Postgres, app, worker, Caddy) | Always Free: A1 Flex up to 4 OCPU and 24 GB RAM in total, 200 GB block storage in total, 10 TB/month egress. Card needed for identity check. **One account per person** | New, **only if it is truly someone else's** (see above). Otherwise owner decision |
| **Porkbun** | Not used by RAP | Yes: registrar of `meet-date-party.com` | Domain is already paid | Already exists (owner) |
| **Cloudflare** | DNS and proxy for RAP hostnames, Full (strict) TLS; R2 support in storage code | Yes: DNS zone, proxy, TLS edge, optionally Tunnel; R2 for media and backups | Free plan: unlimited zones/DNS, proxy, Tunnel free. R2: 10 GB-month storage, 1M Class A and 10M Class B ops per month, no egress fees. R2 needs a card on file; usage above the free amount is billed | New |
| **Infisical** | Secrets for RAP (project `237deba5...`, envs prod and dev), exported to `/opt/rap/.env`, synced to Render/GitHub | Yes: all MDP runtime and backup secrets | Free plan: enough for one small project with a few environments and members | New account, new project |
| **Stripe** | RAP payments (live, sole trader) | Yes: dating plans (`STRIPE_*`) | No monthly fee; per-transaction fees only | **Reuse RAP's account** (owner decision). Use test mode first; later a separate live webhook endpoint and MDP-only products/prices |
| **Email (Resend)** | RAP sends mail via Resend (`EMAIL_PROVIDER=resend`) | Yes: MDP sends mail via SMTP (`MAIL_MODE`, `SMTP_URL`, `MAIL_FROM`, nodemailer). Resend offers SMTP | Free: 3,000 emails/month, 100/day, 1 domain | New |
| **Object storage (R2)** | RAP files buckets (`STORAGE_PROVIDER` s3/r2) and offsite encrypted DB backups (`ARCHIVE_S3_*`) | Yes: media (`MEDIA_DRIVER`, `S3_*`) and offsite backups (`/backup` path in Infisical) | See Cloudflare R2 above. Two buckets fit in the free 10 GB at launch | New (inside the new Cloudflare account) |
| **GitHub** | Code, GHCR images, Actions (currently disabled; manual deploys) | Yes: code repo. Actions not needed while deploys are manual | Free: unlimited private repos | **Reuse** your personal GitHub account. A new account is not needed and GitHub's terms allow one free personal account per person. Keep the repo private |
| **UptimeRobot** | Uptime monitors for RAP | Yes (`MONITORING.md`, gate G8) | Free: 50 monitors, 5-minute interval | New (or reuse; new keeps alerts separate) |
| **Slack** (alerts) | Alert channel for RAP monitors | Optional: MDP alerts via an incoming webhook (`/alerts/SLACK_WEBHOOK_URL`) | Free workspace | Reuse the workspace; new channel and new webhook |
| **Sentry** | RAP error tracking (`SENTRY_DSN`) | Not wired in MDP code today. Optional later | Developer plan: 1 user, about 5k errors/month | New only when MDP adds Sentry |
| **WorkOS** | RAP API accepts WorkOS tokens (multi-issuer auth) | **No.** MDP has its own session-cookie auth (`src/lib/security.ts`, `fo_session`) | n/a | Not needed |
| **Supabase** | RAP auth (Supabase Auth is RAP's identity provider) and DB pooler | **No.** MDP runs its own Postgres on the VM | n/a | Not needed |
| **Render** | RAP frontend hosting / deploy hooks | No. MDP is one Next.js app on the VM | n/a | Not needed |
| **Upstash, PostHog, Twilio, Groq, Jooble** | RAP Redis/analytics/SMS/AI/job-feed integrations | No. MDP has no such integrations. Ticketmaster-style keys are entered in Admin > Sources and stored encrypted in the DB, not in env | n/a | Not needed |

### What the owner must create

1. Oracle Cloud account (only if legitimately separate, see the warning) and one A1 VM.
2. Cloudflare account, zone `meet-date-party.com`, R2 (two buckets).
3. Change nameservers at Porkbun to Cloudflare's.
4. Infisical account and project `meet-date-party`.
5. Resend account and verified sending domain.
6. In the existing Stripe account: MDP products, prices and a webhook endpoint (test mode first).
7. UptimeRobot account and monitors (after first deploy).
8. Optional: a Slack channel and webhook for MDP alerts.

Use one shared mailbox for all MDP signups, for example a new mailbox you own, and turn on 2FA (authenticator app or passkey) on every account. Store recovery codes in your password manager, not in the repo.

## 2. Step-by-step setup (in this order)

### Step 1: Oracle Cloud A1 VM (arm64, Ubuntu)

Only after reading the one-account warning above.

1. Sign up at `https://signup.cloud.oracle.com`. Home region: **Germany Central (Frankfurt)**. The home region cannot be changed later. Frankfurt A1 capacity is often short; if the VM create fails with "Out of capacity", retry later or try another availability domain. Do not upgrade to Pay As You Go to get capacity: that is a paid account (no spending is the rule).
2. Turn on MFA for the admin user.
3. Networking > Virtual Cloud Networks > Start VCN wizard > "Create VCN with Internet Connectivity". Name `mdp-vcn`.
4. Security list ingress: TCP 22 from your own IP only. TCP 80 and 443 from `0.0.0.0/0` only if you use A records (if you use Cloudflare Tunnel, open nothing but 22).
5. Compute > Instances > Create:
   - Name `mdp-prod`, image **Canonical Ubuntu 24.04 (aarch64)**.
   - Shape **VM.Standard.A1.Flex**, 4 OCPU / 24 GB (or less; all of it is free in a new tenancy).
   - Boot volume 100 to 150 GB (200 GB is the free total).
   - Upload a **new** SSH public key made only for MDP (`ssh-keygen -t ed25519 -f ~/.ssh/mdp_prod`). Never reuse the RAP VM key.
6. Reserve the public IP (Networking > Reserved public IPs) so it survives restarts.
7. Then follow `docs/ops/RUNBOOK.md` (Docker, `/opt/mdp/`, compose).

Idle-instance note: Oracle may reclaim Always Free instances that stay almost idle (very low CPU, network and memory use) for 7 days. A running MDP stack normally stays above that.

### Step 2: Cloudflare account and zone

1. Sign up at `https://dash.cloudflare.com/sign-up` with the MDP mailbox. Turn on 2FA.
2. Add a site: `meet-date-party.com`, plan **Free**. Cloudflare scans the existing Porkbun DNS records; review and delete any Porkbun parking records.
3. Note the two nameservers Cloudflare gives you (`xxx.ns.cloudflare.com`).
4. SSL/TLS > Overview: **Full (strict)** (MDP's Caddy issues its own certificate, see `ops/deploy/Caddyfile`). Turn on "Always Use HTTPS".
5. DNS records (after the VM exists), all **Proxied**:
   - `A  meet-date-party.com  -> <VM IP>`
   - `A  www                  -> <VM IP>`
   - `A  admin                -> <VM IP>`
   With Cloudflare Tunnel instead, create the tunnel under Zero Trust > Networks > Tunnels (free) and let it add CNAMEs; store its token in Infisical as `CLOUDFLARE_TUNNEL_TOKEN`.
6. API token (only if automation needs one): My Profile > API Tokens > custom token, scope "Zone DNS Edit" on this zone only. Put it in Infisical, never in chat.

### Step 3: Porkbun to Cloudflare nameservers (owner action, DNS change)

1. Porkbun > Domain Management > `meet-date-party.com` > **Authoritative Nameservers** > Edit.
2. Replace the Porkbun nameservers with the two Cloudflare nameservers from step 2.3. Save.
3. Turn off DNSSEC at Porkbun before the switch if it is on. After Cloudflare shows the zone as **Active**, turn DNSSEC on in Cloudflare and add the DS record it shows at Porkbun.
4. Propagation usually takes minutes to a few hours (up to 24 h). Cloudflare emails when the zone is active.
5. Keep Porkbun's domain lock and auto-renew on. Nothing else is needed at Porkbun.

### Step 4: Cloudflare R2 buckets (media and backups)

1. Cloudflare dashboard > R2 > enable R2 (asks for a card; free usage is not charged). Location hint: **Europe (EEUR)** or jurisdiction EU.
2. Create bucket `mdp-media` (private) and bucket `mdp-backups` (private).
3. R2 > Manage API tokens: create **two** tokens, each "Object Read & Write" scoped to one bucket:
   - `mdp-media-rw` -> Infisical `/runtime`: `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`
   - `mdp-backups-rw` -> Infisical `/backup`: `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`
4. Endpoint: `https://<account-id>.r2.cloudflarestorage.com` -> `S3_ENDPOINT` and `OFFSITE_ENDPOINT`. Region: `auto` -> `S3_REGION` and `OFFSITE_REGION`.
5. Optional lifecycle rule on `mdp-backups` to delete objects older than 30 days to stay inside 10 GB.

### Step 5: Infisical project

1. Sign up at `https://app.infisical.com` (choose the **EU** cloud, `eu.infisical.com`, since you are in Berlin). Turn on 2FA.
2. Create project **`meet-date-party`**. Environments: `prod` (and `dev` if wanted).
3. Create folders `/runtime`, `/backup`, `/alerts` in `prod` and add these secret names (values typed straight into Infisical):

`/runtime` (from `.env.example` and `RUNBOOK.md`):

| Secret | Value source |
|---|---|
| `SOCIAL_DB_PASSWORD` | random, 32+ chars |
| `DATING_DB_PASSWORD` | random, 32+ chars |
| `APP_URL` | `https://meet-date-party.com` |
| `MDP_PUBLIC_HOST` | `meet-date-party.com` |
| `ADMIN_HOST` | `admin.meet-date-party.com` |
| `ACME_EMAIL` | the MDP mailbox |
| `DATA_SOURCE_SECRET` | `openssl rand -base64 32`, run on your own machine |
| `WORKER_INTERVAL_SECONDS` | `300` |
| `PAYMENT_MODE` | `sandbox` until launch |
| `PAYMENT_WEBHOOK_SECRET` | random, or as RUNBOOK says |
| `MAIL_MODE` | `smtp` when Resend is ready (`local` before) |
| `SMTP_URL` | `smtps://resend:<Resend API key>@smtp.resend.com:465` |
| `MAIL_FROM` | `Meet-Date-Party <contact@meet-date-party.com>` |
| `MEDIA_DRIVER` | `s3` |
| `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET` | R2 endpoint, `auto`, `mdp-media` |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | R2 token `mdp-media-rw` |
| `STRIPE_SECRET_KEY` | Stripe **test** secret key (restricted key preferred) |
| `STRIPE_WEBHOOK_SECRET` | from the MDP webhook endpoint |
| `STRIPE_PLUS_PRICE`, `STRIPE_PREMIUM_PRICE` | MDP price IDs |
| `PHOTO_MODERATION_URL`, `PHOTO_MODERATION_TOKEN` | leave empty until a moderation provider is chosen |
| `PRODUCTION_SAFETY_APPROVED` | `false` until the safety sign-off |
| `SOCIAL_DB_IMAGE` | arm64 PostGIS image tag per RUNBOOK |
| `CLOUDFLARE_TUNNEL_TOKEN` | only if using a Tunnel |

`DATABASE_URL`, `DATING_DATABASE_URL`, `DATING_PORT` and `HOST` are set by the compose file from the passwords above; add them only if RUNBOOK says so.

`/backup`: `BACKUP_GPG_RECIPIENT`, `OFFSITE_ENDPOINT`, `OFFSITE_REGION`, `OFFSITE_BUCKET` (`mdp-backups`), `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` (backup-only token).

`/alerts`: `SLACK_WEBHOOK_URL` (optional).

4. Create a **machine identity** (Universal Auth) with read-only access to `prod`, for the VM to export `/opt/mdp/.env`. Store its client secret only on the VM.
5. Never reuse RAP's project `237deba5...` or its machine identity.

### Step 6: Email (Resend)

1. Sign up at `https://resend.com` with the MDP mailbox. Turn on 2FA.
2. Domains > Add `meet-date-party.com`, region **EU (Ireland)**. Better: use a subdomain such as `mail.meet-date-party.com` to keep the root domain's reputation clean.
3. Add the SPF, DKIM and (optional) DMARC records Resend shows in Cloudflare DNS (**DNS only**, not proxied). Wait for "Verified".
4. API Keys > create a "Sending access" key for this domain only. Put it inside `SMTP_URL` in Infisical.
5. Free limit is 100 emails/day; enough for launch-week sign-up and reset mail.

Receiving mail (for `hello@`): Cloudflare Email Routing (free) can forward to your personal mailbox.

### Step 7: Stripe (reuse RAP's account)

1. In RAP's Stripe account, switch to **Test mode** (or a sandbox).
2. Create products "MDP Plus" and "MDP Premium" with their prices. Put the price IDs in Infisical.
3. Create a restricted API key with only the permissions MDP needs, named `mdp-prod`. Put it in Infisical as `STRIPE_SECRET_KEY`.
4. Developers > Webhooks > add endpoint `https://meet-date-party.com/<webhook path from the app>`, select only the events MDP handles. Put its signing secret in `STRIPE_WEBHOOK_SECRET`.
5. Note: one Stripe account means RAP and MDP share one business profile, statement descriptor and payout account. Use a per-product statement descriptor suffix, and check that the account's business description covers a dating/events service; Stripe may treat dating as a restricted business, so confirm before going live.
6. Going live later: repeat 2 to 4 in live mode with live keys. Do not touch RAP's existing webhooks or keys.

### Step 8: GitHub

1. Use your existing personal account. Keep the MDP repo **private**. Given the November 2026 compromise, check that 2FA is on, sessions were revoked and no unknown SSH/deploy keys or OAuth apps exist.
2. Branch protection on `main` after go-live.
3. Actions stay off; deploys are manual (`ops/deploy/manual-deploy.sh`). No GitHub secrets needed for now.

### Step 9: Monitoring (after the first deploy)

1. UptimeRobot: sign up with the MDP mailbox, create the monitors listed in `docs/ops/MONITORING.md` with the `MDP` prefix.
2. Optional: Slack channel `#mdp-alerts`, incoming webhook into Infisical `/alerts/SLACK_WEBHOOK_URL`, connect it in UptimeRobot.

### Not needed for MDP

WorkOS, Supabase, Render, Sentry (until added to code), Upstash, PostHog, Twilio, Groq, Jooble.
