# Security implementation log

## 2026-12-06 — SEC-001/002/004/005/006/011/014, CODE-001

### What changed
- **SEC-001/SEC-011 rate limits**: the single global `mutation-global` (600/min) bucket is replaced by per-client buckets: `mutation-user:<id>` (120/min) when signed in, else `mutation-ip:<hash(ip)>` (60/min), plus a generous overall ceiling `mutation-global` (5000/min). The payment webhook keeps its own `webhook` bucket (src/app/api/webhooks/payments/route.ts); no Stripe routes go through the catch-all router. Rate-limit state lives in the `RateLimit` table (one row per key, reset on expiry); expired rows (older than 1 h) are now pruned on ~1% of mutations so the table stays bounded.
- **SEC-006 client IP**: `clientIp()` trusts only `cf-connecting-ip` (Cloudflare Tunnel). `X-Forwarded-For`/`X-Real-IP` are read only when `TRUST_PROXY=1|true`. Otherwise `"unknown"`.
- **SEC-014 login codes**: limits are now per email+IP (code 5/h, verify 20/15 min) plus per IP (30/h, 60/15 min) and a higher per-email ceiling (20/h, 60/15 min), so an attacker on another IP cannot exhaust the victim's own bucket.
- **SEC-002 EXIF**: `storeMedia` re-encodes JPEG/PNG/WebP with sharp (auto-orient, no metadata kept, same format, animated WebP frames kept, 50 MP pixel limit). Videos are stored unchanged. Type is still detected from magic bytes for every file, so nothing skips the allow-list. Stored `size` is now the sanitized size.
- **SEC-004 18+**: new `Post.explicit` boolean (additive migration `20261216090000_post_explicit_flag`, backfilled from the `[18+]` preview prefix, index on `(authorId, explicit)`). Written on post create/update; `isExplicit()` reads column OR legacy prefix. Subscribers-only stays allowed for 18+ posts. Tips to any creator with any 18+ post (column or prefix, including removed/unpublished) are refused with 400 "Tips are not available for creators who publish 18+ content." Misleading comment in the post route fixed.
- **CODE-001/SEC-005**: `assertSelfConfirmAllowed()` (PAYMENT_MODE=sandbox AND NODE_ENV!=production) guards `sandboxEvent` (subscription confirm/refund) and the PPV/tip self-confirm calls in the creator handler.

### Files
src/app/api/[...path]/route.ts, src/lib/login-code.ts, src/lib/storage.ts, src/lib/payments.ts, src/lib/discovery/adult-content.ts, src/lib/discovery/handlers/creator.ts, prisma/schema.prisma, prisma/migrations/20261216090000_post_explicit_flag/migration.sql, tests/security-fixes.test.ts (new).

### Tests
tests/security-fixes.test.ts: client IP trust, mutation bucket keys, login limit keys, EXIF removal + bad image 400, self-confirm guard, explicit column/prefix, DB test that tips to 18+ creators are refused. typecheck, lint (0 errors) and full vitest suite (519 tests) pass.

### Risks
- Behind any proxy other than Cloudflare (e.g. Render) without `TRUST_PROXY=1`, all anonymous clients share the `unknown` IP bucket (60 mutations/min, 30 login codes/h). Set `TRUST_PROXY=1` there.
- `mutationRateLimit` resolves the session before the auth gate (one extra session lookup per mutation; `viewer()` may already be cached).
- Re-encoding changes bytes/size of uploads; very large PNGs may grow. Image decode failures now return 400.
- Creators who already have 18+ posts silently lose tipping; existing tips are untouched.
- Deploy must run `prisma migrate deploy` before the new code reads `Post.explicit`.
