# Security implementation and release review

This is an implementation record, not an independent penetration-test certification.

| Area | Implemented control | Verification / remaining boundary |
|---|---|---|
| Passwords | Salted scrypt hashes, 12-character registration/reset minimum | No plaintext password persistence; monitor CPU/memory under abuse |
| Sessions | Random opaque token, only SHA-256 identifier stored, HttpOnly/SameSite strict cookie, expiry and revocation | Secure cookie in production requires HTTPS; no device session-management screen yet |
| Account recovery | Expiring hashed one-time tokens, session revocation on reset | Local outbox is development only; SMTP delivery must be verified |
| Adult eligibility | Registration validation plus DB DOB constraint | Self-declared birth date, not identity/age-document verification |
| Authorization | Session-backed owner/match/admin checks; matched users only for chat | Run integration IDOR and websocket tests before release |
| CSRF | Exact Origin checks and strict cookies | Configure public origin correctly; webhook exempt only for signed provider events |
| Validation | Zod inputs, UUIDs, bounded strings/images, parameterized SQL | HTML is rendered as React text; no user HTML execution intended |
| Abuse | Fastify global200/min and auth20/min IP rate limiting, typing throttle | Single-process limits; add distributed/account-scoped controls and operational monitoring |
| Uploads | File/size restrictions, Sharp decode/re-encode, pixel limit, private authenticated route | Typed remote moderation and audited manual approval exist; provider delivery remains unverified; production defaults pending |
| Location | Consent and private coordinates; only approximate optional distance exposed | Revocation clears stored coordinates; verify media authorization after visibility changes |
| Safety | Blocks terminate matches, reporting queue, admin suspension and audit | Human moderation staffing, appeals and escalation policy remain operational work |
| Billing | Sandbox-only keys, signature verification, unique events, provider state lookup | No successful provider transaction is claimed without configured credentials/test evidence |
| Secrets/logs | Ignored local runtime data, env-based provider secrets, sensitive production headers redacted | Never publish local outbox, session cookies, screenshots of personal data or database backups |

## Dependency review

Initial `npm audit --json` on 2026-11-27 returned five vulnerable packages (three high, two moderate). The lead upgraded `@fastify/static` to 11.0.0, Nodemailer to 10.6.1 and Sharp to 0.35.5. A fresh `npm audit --json` after those changes returned **0 vulnerabilities** across 296 reported dependencies. This checks the advisory database, not all possible vulnerabilities or deployment configuration.

## Release security gates

Use a restricted application database role, HTTPS reverse proxy, secret manager, explicit allowed origin, reliable SMTP and verified media storage/moderation. Verify backup restoration, retention/deletion, incident response, abuse escalation and account/role administration. Measure rate limits and discovery queries under load. Test cross-user media/message access, blocked/suspended session behavior, unsigned/replayed webhooks and invalid uploads.

Account deletion currently anonymizes and hides the account while retaining some historical safety, message and billing records. A documented legal/operational retention schedule and file cleanup worker are required before real-user release. Do not describe this as immediate physical erasure of every record.

`PAIRLY_TEST_RATE_LIMIT_MAX` can raise the global budget for nonproduction synthetic browser scans only. Production ignores it; the authentication limit remains20/min.
