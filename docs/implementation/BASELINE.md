# Baseline checks (Phase 0)

Run 2026-12-06 on the local working tree, macOS, no code changes. Commands run from repo root.

| Check | Command | Result |
|---|---|---|
| Typecheck (app) | `npm run typecheck` (`tsc --noEmit`) | PASS, 0 errors |
| Lint | `npm run lint` (`eslint .`) | PASS, 0 errors, 21 warnings |
| Typecheck (dating) | `npm run typecheck:dating` | PASS, 0 errors |
| Unit tests | `npm test` (`vitest run`) | FAIL: 40 files (38 passed, 2 failed); 510 tests: 498 passed, 6 failed, 6 skipped |
| Migrations | `npx prisma migrate status` | NOT RUN TO COMPLETION: P1001, cannot reach local DB `127.0.0.1:55440` (from `.env`; local, so it was safe to try). 16 migration dirs in `prisma/migrations`. |

## Failing tests

All failures are environmental: the local Postgres (`npm run db:local`) was not running, so Prisma throws `PrismaClientInitializationError: Can't reach database server at 127.0.0.1:55440`.

- `tests/login-code.test.ts` > login code lifecycle (db):
  - issues once per 60 s and invalidates older codes
  - accepts the right code once (single use)
  - locks the code after 5 wrong attempts, even if the right code follows
  - rejects expired codes
  - creates a verified, pending user for a new email and verifies an existing one
  - refuses suspended accounts
- `tests/social-db.test.ts`: 6 tests skipped, and the file fails in `beforeAll`/`afterAll` (`db.city.findFirst`, `db.conversation.deleteMany`)

Other DB suites (`*-db.test.ts`) appear to skip themselves when there is no DB, so they pass without exercising the DB. The real DB coverage is lower than "498 passed" suggests. Re-run with `npm run db:local` started to get a real baseline.

## Lint warnings (21, by rule)

- 7: `@next/next/no-location-assign-relative-destination` (`window.location.href` / `.assign()` used for internal navigation)
- 3: `@next/next/no-img-element`
- 6: `@typescript-eslint/no-unused-vars` (for example `src/lib/discovery/http.ts:6` `viewer`)
- 1 each: `react-hooks/exhaustive-deps`, `no-unused-expressions`, `import/no-anonymous-default-export`, plus 2 more single warnings (see the full eslint output)

## Not run

- `npm run test:dating` (needs the dating DB; CI runs it, see `.github/workflows/ci.yml`)
- `npm run build`, `test:e2e`

## Re-run 2026-12-06 with local DB up

- `npm run db:local` started Postgres on 127.0.0.1:55440; the local DB was behind (15 migrations pending).
- `npx prisma migrate deploy` (LOCAL dev DB only) applied all migrations.
- `npm test`: **40/40 files, 510/510 tests passed**, 0 skipped. Earlier failures were environmental (DB down / unmigrated), not code defects.
