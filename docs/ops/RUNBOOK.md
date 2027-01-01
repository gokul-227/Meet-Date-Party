# Meet-Date-Party operations runbook

See the private ops notes for deployment inventory and approved commands.

## A. Health and monitoring

| Check | How |
|---|---|
| Uptime + DB | `curl -s https://meet-date-party.com/api/health` gives `{"status":"ok","db":"ok","ms":..}` (200) or 503 when the DB does not answer `SELECT 1` within 2 s. `/api/health/live` (no DB) and `/api/health/ready` also exist. |
| Worker health ping | `mdp-job-cron` hits `/api/health/live` every 10 minutes (keeps Render free warm, see section F) and `/api/health` (with the DB check) once an hour. It posts to Slack when the hourly check fails twice in a row, so at most once an hour. Slack posting needs the Worker secrets `SLACK_BOT_TOKEN` and `SLACK_CHANNEL`; without them failures only show in the Worker logs. |
| App errors | Every 5xx from `/api/*` and `/api/jobs/*` logs one JSON line `{"level":"error","msg":"api failure","requestId":...,"path":...,"error":...}` and returns the same id in the `x-request-id` header and `requestId` body field. A Slack alert goes to the errors channel (`SLACK_CHANNEL_ALERTS_ERRORS`, falling back to `SLACK_CHANNEL_DEFAULT`), deduplicated per route and error name (`src/lib/ops-log.ts`, `src/lib/slack.ts`). |
| Mail auth | `dig +short TXT _dmarc.meet-date-party.com` (expect `v=DMARC1; p=none; rua=mailto:contact@meet-date-party.com; fo=1`), `dig +short TXT resend._domainkey.meet-date-party.com`, `dig +short TXT send.meet-date-party.com` (SPF for the Resend bounce domain). DMARC aggregate reports arrive at contact@ (forwarded to the owner's Gmail). Raise to `p=quarantine` after two weeks of clean reports. |

## B. Job status

Check the authenticated job dashboard for freshness and failures. Avoid overlapping runs. Keep authorization headers and job payloads out of logs.

## C. Read logs

Use the private logging console. Restrict access and redact identifiers before sharing.

## D. Redeploy

Follow [VM operations](VM.md) and verify the revision, health and worker progress.

## E. Rotate secrets

Follow [secret rotation](SECRETS.md). Include application, mail, payment, storage, edge, CI and monitoring consumers. For legacy provider recovery see the private ops notes.

## F. Edge cache rules

`ops/cloudflare/cache-rules.json` is the zone's cache ruleset (Cloudflare dashboard: Caching > Cache Rules, or the
Rulesets API, phase `http_request_cache_settings`). Rules are evaluated in order and the last match wins: static
assets, OG images, then anonymous public HTML (edge TTL follows the origin's `Cache-Control`, which
`src/lib/edge-cache.ts` sets to `s-maxage=60` only for anonymous public pages), then the bypass rule for the API, the
admin host, auth/account/dating paths and any personalising cookie. Without the HTML rule Cloudflare answers every
page `cf-cache-status: DYNAMIC` and each anonymous view renders on the 1-CPU app.

**Apply the HTML rule only after the deploy purge works.** A cached page names the `_next/static` chunks of the
build that rendered it, and a deploy replaces the image (old chunks are gone at the origin); Remote AI Platform
removed its edge HTML caching for exactly this reason. The "Deploy (VM)" workflow purges the zone cache after the new
SHA is live when the repository secrets `CLOUDFLARE_ZONE_ID` and `CLOUDFLARE_CACHE_PURGE_TOKEN` (scope: Zone > Cache
Purge on this zone only) are set; check its log says the purge ran before adding the rule. After changing the zone, check a
public page twice with `curl -sI` (`HIT` on the second request) and a signed-in request (`DYNAMIC`/`BYPASS`).

What the origin sends (`src/lib/edge-cache.ts`, set in `src/proxy.ts`):

| Request | Cache-Control |
|---|---|
| Anonymous GET of `/events*`, `/venues/*`, `/cities/<city>`, `/things-to-do*`, `/ideas*`, `/nightlife`, `/organizers/*`, `/artists/*`, `/communities/<slug>`, `/discover`, legal and help pages | `public, s-maxage=60, stale-while-revalidate=600`, no `Set-Cookie` |
| `/`, `/cities`, `/communities` (they pick a city from Cloudflare's visitor-location headers) | `private, no-store` (not cached) |
| Any page with a `fo_session`, `sid` or `mdp_city` cookie, the admin host, sign-in, dating, account and every other page | `private, no-store` |
| `/api/*` | signed-in or personal: `private, no-store`; anonymous public listings: `public, max-age=30, s-maxage=60` (the edge bypasses `/api` anyway) |
| `/covers/*`, `/og/*`, app icons | public with their own TTL |
| `/_next/image` | Next's own header; bypassed at the edge because the answer (AVIF or WebP) depends on `Accept` |

The bypass expression the zone must carry last (copy of `ops/cloudflare/cache-rules.json`, "Bypass" rule, action
"Bypass cache"):

```
starts_with(http.request.uri.path, "/api/") or http.host eq "admin.meet-date-party.com"
or starts_with(http.request.uri.path, "/auth") or starts_with(http.request.uri.path, "/account")
or starts_with(http.request.uri.path, "/dating") or starts_with(http.request.uri.path, "/_next/image")
or ((http.cookie contains "session" or http.cookie contains "fo_session" or http.cookie contains "sid="
     or http.cookie contains "mdp_city")
    and not (starts_with(http.request.uri.path, "/_next/static/") or starts_with(http.request.uri.path, "/og/")))
```

## 0. Isolation rules

Use dedicated networks, volumes, credentials and database roles. Sharing a host requires owner approval.

## 1. Approval gate checklist

Each item needs explicit owner sign-off before it happens:

- [ ] G1: Host choice. A new Always Free VM, or the existing RAP VM (check free RAM: MDP limits total about 6.5 GB).
- [ ] G2: Infisical MDP project created and populated.
- [ ] G3: Cloudflare DNS records created by the owner.
- [ ] G4: Shared VM edge decision if on RAP's VM.
- [ ] G5: Offsite backup bucket and GPG recipient chosen. First backup and restore drill passed.
- [ ] G6: `PRODUCTION_SAFETY_APPROVED` stays `false` until age assurance, moderation and consent operations are approved.
- [ ] G7: Payments stay `PAYMENT_MODE=sandbox` (ADR-009) until a separate live-payments approval.
- [ ] G8: UptimeRobot monitors and Slack alerts created (docs/ops/MONITORING.md).
- [ ] G9: Data sources stay disabled until each source's commercial use terms are verified (ADR-007).

## 2. Deployment and recovery

See [VM operations](VM.md) for deployment prerequisites. Keep the exact DNS, edge policy and provisioning steps in private ops notes. Verify TLS, access controls and cache exclusions before switching traffic.

Exercise rollback quarterly and after the first two deploys. Test a restore monthly and before risky migrations. Use a separate target and record results privately. Never replace live data during a drill.

## 3. Local and staging

`compose.yaml` at the repo root is a fresh staging stack (PostGIS social-db, dating-db, app, worker) for a disposable environment. It never imports the workstation databases.

### Pull request regression checklist

- Run `node --test scripts/release-baseline.test.mjs` for seed instructions, report indexes and themed actions.
- Check the verify job runs both `npm test` (including site headers and database cases) and `npm run test:dating` against disposable databases.
- Confirm a temporary reversal of a covered change fails its check. Restore it before submitting.
