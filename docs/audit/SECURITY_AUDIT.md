# Security and privacy audit (read-only)

Date: 2026-12-06. Scope: Next.js app (`src/`), Fastify dating module (`modules/dating/src/server`), Prisma schema (`prisma/schema.prisma`).
Spec reference: `meet-date-party-redesign.md` sections 9.3 and 12.
Method: source review only. No code, config, database or production system was changed, and the live site was not probed. No secret values were printed. Production env values (for example `PAYMENT_MODE`) were **not** verified, so findings that depend on them are marked Suspected.

Severity: P0 = exploitable now, severe; P1 = high, fix before or right after launch; P2 = medium; P3 = low / hardening.
Status: **Confirmed** = shown in source; **Suspected** = depends on deployment/config or needs a runtime check.

> This is a technical review, not a legal opinion. It does **not** state GDPR compliance. Items marked **LEGAL** need review by a qualified privacy/legal specialist.

## Summary

| ID | Sev | Status | Title |
|---|---|---|---|
| SEC-001 | P1 | Confirmed | One global mutation rate-limit bucket lets one client block every write site-wide |
| SEC-002 | P1 | Confirmed | Uploaded images are stored byte-for-byte: EXIF (including GPS) is kept |
| SEC-003 | P1 | Confirmed | No self-service account deletion or data export in the main app (privacy page/terms promise it) — LEGAL |
| SEC-004 | P1 | Confirmed | 18+ posts may be "subscribers-only" (paid subscription) and 18+ creators can receive tips — conflicts with "18+ is never monetized" |
| SEC-005 | P2 | Suspected | Users can self-confirm sandbox payments; safe only if production `PAYMENT_MODE` is not `sandbox` |
| SEC-006 | P2 | Confirmed | Rate-limit IP comes from client-settable headers (`cf-connecting-ip`, `x-forwarded-for`) |
| SEC-007 | P2 | Confirmed | Admin: single all-powerful `ADMIN` role, no MFA/step-up, same 7-day session as users |
| SEC-008 | P2 | Confirmed | Admin APIs are reachable from the public host (host gating covers pages only) |
| SEC-009 | P2 | Confirmed | Dating account deletion is a soft delete: photos, messages, DOB and likes are kept — LEGAL |
| SEC-010 | P2 | Confirmed | Admin user delete leaves media objects in storage and fails for most real users |
| SEC-011 | P2 | Confirmed | Payment webhook shares one global rate-limit bucket |
| SEC-012 | P3 | Confirmed | Admin audit rows written outside the mutation transaction in console services |
| SEC-013 | P3 | Confirmed | Dating distance buckets (5 km) still allow coarse trilateration |
| SEC-014 | P3 | Confirmed | Login-code request limit (5/h per email) lets anyone lock a victim out of sign-in |
| SEC-015 | P3 | Confirmed | Hard-coded dev DB URL fallback in dating server code |
| SEC-016 | P3 | Confirmed | 18+ gate in main app is self-attestation only — LEGAL |
| SEC-017 | P3 | Suspected | No retention/purge jobs for sessions, login codes, rate-limit rows, audit log, deleted-user data — LEGAL |
| SEC-018 | P3 | Confirmed | CSP allows `'unsafe-inline'` scripts |

No P0 found. No IDOR found in the routes reviewed (see "Verified controls").

## Findings

### SEC-001 — Global mutation rate limit is a shared bucket (P1, Confirmed)
Evidence: `src/app/api/[...path]/route.ts:131-134` — every non-GET request runs `checkOrigin(req)` then `rateLimit("mutation-global", 600)`. The key is a constant, so all users share 600 writes/minute. `checkOrigin` (`src/lib/security.ts:104-127`) only compares the `Origin` header, which non-browser clients set freely, and anonymous routes (`gate-events`, `contact`, `auth/code/request`, `src/lib/auth-gate/server.ts:3-15`) pass the gate.
Impact: one script sending ~10 req/s keeps every user's posts, messages, RSVPs, logins and admin actions at HTTP 429.
Recommendation: key the limiter per user id (signed in) or per IP (anonymous); keep a much higher global ceiling only as a circuit breaker, or move it to Cloudflare rate-limiting rules.
Regression risk: low; watch tests that assert 429s.

### SEC-002 — Image metadata (EXIF/GPS) not stripped (P1, Confirmed)
Evidence: `src/lib/storage.ts:20-80` — `storeMedia` validates type with `file-type`, then writes the original `buffer` to S3/disk unchanged. No `sharp` or EXIF removal in `src/lib` (only `src/lib/media/ai-cover-gen.ts` uses sharp). Applies to avatars, covers, posts and **message** attachments.
Impact: photos taken on phones commonly carry GPS coordinates; anyone who can view the media can read the uploader's location. Severe for a dating/social product. (The dating module is fine: `modules/dating/src/server/app.ts:566-575` re-encodes with sharp to WebP.)
Recommendation: re-encode images with `sharp().rotate()` (drops metadata by default) before storing; for MP4/WebM strip metadata (ffmpeg) or document the risk. Backfill existing objects.
Regression risk: medium (CPU/memory on upload, orientation handling, size changes).

### SEC-003 — No account deletion or data export for main-app users (P1, Confirmed, LEGAL)
Evidence: no self-service delete or export route in `src/app/api/[...path]/route.ts` or `src/lib/discovery/handlers/*`; `GET /api/me` (`route.ts:144-145`, `src/lib/queries.ts:364-375`) returns only profile, email, creator and settings. Deletion exists only for admins (`src/lib/admin/users.ts:98-110`). `src/app/(legal)/terms/page.tsx:76` says "You can delete your account at any time in your settings". The dating module does have `DELETE /api/v1/account` (`modules/dating/src/server/app.ts:1293-1321`) but no export.
Impact: GDPR Art. 15/17/20 requests can only be handled manually; the published terms describe a feature that does not exist.
Recommendation: add an authenticated, re-confirmed "delete account" flow (anonymize/cascade, delete media objects, revoke sessions, cancel subscriptions) and a JSON export of the user's data across both modules; or correct the legal text until then. LEGAL: retention exceptions (payments, reports), response deadlines.
Regression risk: medium (FK constraints: payments/reports block hard deletes today).

### SEC-004 — 18+ content can still be monetized indirectly (P1, Confirmed, owner decision needed)
Evidence: `src/lib/discovery/adult-content.ts:1-5, 32-37` — explicit posts block PPV, tiers and per-post tips, but `visibility: "SUBSCRIBERS"` is explicitly allowed ("owner decision 2026-12-04"), and creator subscriptions are paid (`route.ts:826-925`). Tips are sent to a creator, not a post (`src/lib/discovery/handlers/creator.ts:235-262`), so a creator who publishes only 18+ content can be tipped. The comment at `route.ts:627` says "subscribers-only" is blocked, but `assertNotMonetizable` ignores `visibility` — comment and code disagree.
Also: the explicit flag is a text prefix on `Post.preview` (`adult-content.ts:6-25`), not a column — fragile.
Recommendation: confirm the rule with the owner. If "never monetized" is strict, reject `SUBSCRIBERS` for explicit posts and decide on tips for creators with explicit content. Add an `explicit` column (schema request already noted). LEGAL/payment-processor review (Stripe restricted-business terms).
Regression risk: low for the check; medium for the schema change.

### SEC-005 — Self-confirmable sandbox payments (P2, Suspected)
Evidence: `route.ts:926-938` (`subscriptions/confirm`) and `creator.ts:258-262` (tip confirm) let the paying user mark their own transaction `SUCCEEDED` via `sandboxEvent`, guarded only by `paymentProvider()` requiring `PAYMENT_MODE=sandbox` (`src/lib/payments.ts:42-49`, `src/lib/discovery/creator-payments.ts:49,98-99`). The same variable switches the dating module to live Stripe (`modules/dating/src/server/billing.ts` `billingMode`).
Impact: if production ever runs with `PAYMENT_MODE=sandbox`, any user gets free creator subscriptions/PPV; if it runs `live`, creator payments are 503 (dead UI).
Recommendation: verify production value (names only); gate sandbox self-confirm additionally on `NODE_ENV !== "production"` or a dedicated flag; hide creator-payment UI when unavailable.
Regression risk: low.

### SEC-006 — Spoofable client IP for rate limits (P2, Confirmed)
Evidence: `src/lib/login-code.ts:22-30` trusts `cf-connecting-ip`, then the first `x-forwarded-for` hop. Used by login-code and contact limits (`route.ts:275`, `src/lib/admin/handler.ts`).
Impact: if the origin is reachable other than through Cloudflare, or the proxy appends rather than overwrites, per-IP limits are bypassable by rotating the header.
Recommendation: trust `cf-connecting-ip` only when the request is known to come via Cloudflare (origin firewall / authenticated origin pulls), otherwise use the last proxy-added hop. Verify origin lock-down on the VM.
Regression risk: low.

### SEC-007 — Admin least privilege, MFA and session (P2, Confirmed)
Evidence: roles are `SUBSCRIBER | CREATOR | ADMIN` (`prisma/schema.prisma:12`); every admin check is `role === "ADMIN"` (`src/lib/admin/core.ts:9-14`, `src/lib/discovery/http.ts`). Admin sessions use the user session (7 days, `src/lib/security.ts:76-92`). No MFA/step-up for role changes, deletes, refunds or flags. Any admin can grant ADMIN (`src/lib/admin/users.ts:83-96`).
Recommendation: add granular staff roles (support, moderator, billing, owner), require WorkOS MFA for ADMIN, shorter idle timeout on the admin host, and step-up (re-auth) for destructive actions. Two-person rule or owner-only for granting ADMIN.
Regression risk: medium.

### SEC-008 — Admin APIs on the public host (P2, Confirmed)
Evidence: `src/proxy.ts:1-4` and `src/lib/discovery/admin-host.ts:13-17` hide only `/admin` pages on the public host; `/api/console/*`, `/api/admin-v2/*`, `/api/admin/action`, `/api/admin-sources/*` are served on every host. `checkOrigin` accepts both the public and admin origins (`security.ts:110-118`). Server-side role checks are present on all of them, so this is defense in depth, not a bypass.
Recommendation: reject admin API prefixes unless the host is `ADMIN_HOST` (in `proxy.ts`), so an XSS on the public site cannot drive admin APIs with an admin's public-host session.
Regression risk: low (Slack `/mdp` uses its own routes).

### SEC-009 — Dating deletion keeps personal data (P2, Confirmed, LEGAL)
Evidence: `modules/dating/src/server/app.ts:1293-1321` sets `status='deleted'`, rewrites email/name/bio/location, ends matches — but `profile_photos` rows and files in `.data/media`, messages, `users.dob`, gender/orientation/prompts fields, likes/passes, and reports remain. Orientation is special-category data.
Recommendation: delete photo files and rows, clear prompts/gender/orientation/dob, define message retention; document what is kept and why. LEGAL review.
Regression risk: medium.

### SEC-010 — Admin user delete (P2, Confirmed)
Evidence: `src/lib/admin/users.ts:98-110` does `db.user.delete` (cascades) but never deletes `Media` objects from S3/local storage; it fails with 409 for anyone with payments, reports or owned content, so "delete" is unusable for most real accounts and admins fall back to suspend (no erasure).
Recommendation: implement an anonymize-and-purge path shared with SEC-003.

### SEC-011 — Webhook global bucket (P2, Confirmed)
Evidence: `src/app/api/webhooks/payments/route.ts:17` `rateLimit("webhook", 200)` before signature check. Unauthenticated floods can make the provider's genuine events fail. (Dating Stripe webhook verifies with `constructEvent`, `modules/dating/src/server/billing.ts:94-101`; fine.)
Recommendation: verify the signature first, then rate-limit, or rely on Cloudflare.

### SEC-012 — Audit write outside transaction (P3, Confirmed)
Evidence: `src/lib/admin/users.ts:87-93` (and similar in `content.ts`, `platform.ts`, `billing.ts`) writes the audit row after the transaction commits. A failure there leaves an unaudited mutation. The legacy `admin/action` path does it inside the transaction (`route.ts:1188-1195`).
Recommendation: pass `tx` to `writeAudit`.

### SEC-013 — Distance trilateration (P3, Confirmed)
Evidence: `modules/dating/src/server/features.ts:132-135` rounds to 5 km; the viewer can change their own coordinates freely (`app.ts:451-452, 470-515`) and call `GET /discovery/:id` repeatedly. Exact coordinates are never returned (`app.ts:157-170`) — good.
Recommendation: rate-limit location changes and per-target distance reads; snap stored coordinates to a grid.

### SEC-014 — Login lockout (P3, Confirmed)
Evidence: `route.ts:275-276` — 5 code requests per hour per email. An attacker can exhaust a victim's quota.
Recommendation: per-(email, IP) quotas with a separate, higher per-email ceiling.

### SEC-015 — Dev DB URL fallback (P3, Confirmed)
Evidence: `modules/dating/src/server/db.ts:4-6` falls back to a localhost URL with a dev password when `DATABASE_URL` is unset. Not a real secret, but production should fail closed.

### SEC-016 — Age gate is self-attestation (P3, Confirmed, LEGAL)
Evidence: `route.ts:404-438` requires `ageConfirmed: true` only; no DOB in the main app. The dating module checks DOB ≥ 18 (`modules/dating/src/server/unified.ts:110-113`). 18+ media is shown to any signed-in user who adds `?adult=1` (`adult-content.ts:40-50`, `storage.ts` media check only requires sign-in). LEGAL: age assurance obligations for explicit content in target markets.

### SEC-017 — Retention (P3, Suspected, LEGAL)
Only past-event cleanup was found (`src/lib/jobs/refresh.ts:56`). No purge of expired `Session`, `LoginCode`, `AccountToken`, `RateLimit`, old `AuditLog` detail, support tickets or contact IPs.

### SEC-018 — CSP (P3, Confirmed)
Evidence: `next.config.ts:51-52` `script-src 'self' 'unsafe-inline'`. Needed today for the theme script (`src/app/layout.tsx:39`). Move to nonces/hashes to make XSS harder to exploit.

## Verified controls (no finding)

- **Sessions**: random 32-byte token, SHA-256 stored, `httpOnly`, `secure` in prod, `sameSite=lax`, rotated on login, deleted on logout and suspension (`src/lib/security.ts:30-99`, `route.ts:1156`). Suspended users resolve as signed out.
- **Email code**: 6 digits, 10 min TTL, 5 attempts, constant-time compare, bound to email, IP+email limits (`src/lib/login-code.ts`, `route.ts:271-347`). WorkOS Magic Auth when configured.
- **OAuth (Google/Microsoft)**: state + PKCE + nonce, `jose` `jwtVerify` with RS256 and JWKS, issuer/audience/exp checks, Microsoft tenant-bound issuer, email treated as verified only when the provider vouches (`src/lib/oauth.ts:54-260`). Unverified-email linking refused (`src/lib/workos-link.ts:7-12`).
- **CSRF**: Origin check + `Sec-Fetch-Site` on every non-GET (`route.ts:131`, `security.ts:104`); dating module requires Origin in production (`modules/dating/src/server/app.ts:319-328`). No server actions exist (`"use server"`: 0 files).
- **Authorization / IDOR**: sampled every handler family. Owner/participant checks present: media (`storage.ts:82-130`), conversations (`queries.ts:335-342`, `social.ts:415-425`), posts edit/delete (`route.ts:621-626, 724-745`), comments (`route.ts:231-268`), events manage/RSVP decide/check-in (`events.ts:70-74, 575-643`), organizers (`events.ts:410-414, 790-793, 889-895`), dating media/matches/conversations (`app.ts:107-120, 659-682, 929-945`). Admin routes call `requireStaff`/`admin(ctx)`/`requireAdmin` before routing (`src/lib/admin/handler.ts:118-125`, `src/lib/discovery/handlers/admin.ts:459`, dating `app.ts:1235, 1442, 1487, 1518, 1557`).
- **SQL injection**: Prisma tagged templates only; `Prisma.raw` used with constant table/column names (`src/lib/discovery/geo.ts:8-14`, `handlers/search.ts:58-72`); dating uses parameterized `pg` queries throughout. No `$queryRawUnsafe`.
- **XSS**: `dangerouslySetInnerHTML` only for a constant theme script and JSON-LD escaped with `<` → `<` (`src/lib/seo.ts:908-910`). No markdown renderer on user content.
- **Uploads**: size caps, magic-byte type check, random keys, SSE on S3, `nosniff` and `private, no-store` on serve (`storage.ts`, `src/app/api/media/[id]/route.ts`). Dating: 8 MB, sharp re-encode, pixel limit.
- **Webhooks**: Stripe `constructEvent` with `STRIPE_WEBHOOK_SECRET` and app-tag filter; sandbox HMAC with timestamp window; Slack v0 HMAC with 5-min window (`src/lib/slack-security.ts`). Jobs/ops endpoints use constant-time bearer compare with minimum length (`src/lib/jobs/auth.ts`).
- **Location**: dating strips lat/lng from responses, distance needs both users' consent, honours `hide_distance`, nulls coords when consent is withdrawn (`app.ts:157-170, 490`). Main app stores only city, not user coordinates.
- **Blocking/reporting**: blocks filtered in discovery, search, events, invites, dating conversations; reports for 8 target types with moderation actions (`handlers/admin.ts:15, 185-205`).
- **Logging**: Fastify redacts cookies (`app.ts:292`); Sentry scrubber present (`src/lib/sentry-scrub.ts`); error logs avoid bodies. Not exhaustively verified.
- **Secrets in git**: `.gitignore` covers `.env` and `.env.*` (except `.env.example`); `.env` and `.env.production.local` are ignored and absent from history. `git grep` for key patterns found only localhost dev DB URLs, test placeholders (`xoxb-test`, fake `sk_test`/`whsec` in tests) and docs. No live credentials found.

## Items for legal / specialist review (GDPR)
Lawful basis and consent records for special-category data (orientation, gender identity, sexual-content preferences); age assurance for 18+ content; DSAR (export) and erasure process and deadlines; retention schedule; processors list (Stripe, WorkOS, Sentry, Slack, Cloudflare, S3/B2 provider) and DPAs; whether Slack notifications containing usernames/emails (`slack.notifySignup` at `route.ts:342`) are acceptable; the shared Stripe account with another product; privacy notice accuracy vs. actual features (SEC-003).
