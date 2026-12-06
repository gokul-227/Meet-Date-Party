# Issue Register (master index)

Detailed entries: [ISSUE_REGISTER_CODE.md](ISSUE_REGISTER_CODE.md) (CODE-*), [ISSUE_REGISTER_LIVE.md](ISSUE_REGISTER_LIVE.md) (LIVE-*), [SECURITY_AUDIT.md](SECURITY_AUDIT.md) (SEC-*).
Severity: P0 critical, P1 major, P2 important, P3 minor. Status changes are recorded here.

## Duplicates merged
- SEC-003 = CODE-002 (self-service deletion/export).
- SEC-005 = CODE-001 (self-confirm sandbox payments). **Verified 2026-12-06: production `PAYMENT_MODE=live` on the VM**, so this can't be exploited in production. Downgraded to P3 hardening.
- CODE-014 ≈ LIVE-017 (login redirect drops the destination).

## Owner decisions (2026-12-06)
- SEC-004: keep subscribers-only 18+ posts, block tips to creators with 18+ posts, and add a real adult column.
- SEC-003: self-service deletion with a 30-day grace period, then a purge (media and dating data included), plus a JSON export.
- Deploy directly to production after each verified phase.

## Fix order and status

| Priority | IDs | Phase | Status |
|---|---|---|---|
| P1 security | SEC-001, SEC-006, SEC-011 (rate limit per client) | 6/8 | Open |
| P1 privacy | SEC-002 (EXIF/GPS strip) | 8 | Open |
| P1 GDPR | SEC-003/CODE-002, SEC-009, SEC-010 | 7/8 | Open |
| P1 policy | SEC-004 | 8 | Open |
| P2 dating reliability | CODE-004, CODE-005, CODE-007, CODE-006 | 6 | Open |
| P2 mobile layout | LIVE-001, LIVE-002, LIVE-003 | 4/6 | Open |
| P2 a11y | LIVE-004, LIVE-005 | 11 | Open |
| P2 perf | CODE-008, CODE-009, LIVE-018, CODE-019 | 9 | Open |
| P2 admin | SEC-007, SEC-008 | 5/8 | Open |
| P2 tech debt | CODE-003, CODE-018 | 7 | Open (incremental only) |
| P3 | CODE-010–017, CODE-020, CODE-021, LIVE-006–016, SEC-012–018, CODE-001 hardening | 6/11 | Open |
