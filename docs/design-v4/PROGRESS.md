# Meet Date Party v4

## Resume here
Next verify signed-in navigation with isolated local fixtures. Capture missing authenticated baseline states before changing those views. Restart the isolated cluster on port 55847 with localhost binding and source .local/env. Both servers stopped after verification.

Shared raspberry tokens, signed-out landing layout, launch FAQ and two Playwright checks implemented. Shell search now offers grouped suggestions and clearable recent searches. The rail now keeps identity above section navigation and reserves duplicate primary tabs for the drawer. Discover now has a compact search header and neutral city shortcuts. Next check the signed-in rail and mobile navigation, then verify the populated landing preview, auth, core workflows, settings, legal and staff tools. Keep the matrix open until every relevant state is reviewed.

Baseline commit is the parent of the route inventory commit. Evidence under portfolio-program/evidence/mdp includes 258 before captures across 129 paths (390 and 1440). Some are redirects, errors or unenrolled states, including complete-profile and dating/admin. Recapture those with appropriate fixtures and host, plus dynamic routes and boundary states, from baseline. Do not count those as verified. Local setup used npm ci, Prisma generation and migrations on an isolated PostgreSQL 18 cluster. Stop the cluster before changing dependencies.

## Decisions taken
Use a disposable local PostgreSQL 18 cluster with PostGIS. Keep existing session, age and authorization gates.

## Questions for owner
None so far.

## Verification report
0 of 177 entries closed. Reviewed landing screenshots at all seven widths and dark at 390 and 1440, with no horizontal overflow. Both landing Playwright tests passed. Shell search passed mobile and desktop Playwright checks for Escape, submission and history clearing. Reviewed all seven search screenshots on /discover after fixing the narrow mobile input. Reviewed grouped event and venue results at all seven widths using Playwright response fixtures (after/grouped-*.png). The desktop test checks both link targets and rail expansion. Live database matches still need verification. Used Next directly for browser tests because the separate dating migration failed during combined startup. Dating remains unverified. Lint passed with 19 warnings, typecheck and production build passed. Parallel Vitest runs encountered foreign key conflicts in events and social cleanup. All 877 tests across 79 files passed with `npm test -- --no-file-parallelism`. No live services used for verification.

Discover checkpoint — reviewed signed-out empty hub captures in after/hub-*.png at seven widths and dark at 390 and 1440. No page overflow. Both discover-v4 Playwright tests passed against the local production build, including scoped header axe checks and encoded query submission. Lint passed with 19 warnings, typecheck and build passed, 877 serial unit tests passed. The local cluster in .local/v4pg is stopped. Populated, selected-city and signed-in states and full-page accessibility still need review.

Auth checkpoint — Reviewed after/login-*.png and after/register-*.png at seven widths plus dark 390 and 1440. Fixed mobile brand duplication and desktop contrast. Four production Playwright tests passed with full-page axe checks. Lint passed with 19 warnings, typecheck and production build passed, 877 serial unit tests passed. No email sent or external OAuth exercised. Routes remain open.

Code recovery checkpoint — Reviewed after/code-*.png on login across seven widths plus dark 390 and 1440. No overflow. Restored keyboard focus after rejected codes, associated errors with the field and increased recovery targets to 44px. Six production Playwright checks passed including axe, resend cooldown, address changes and return to discover on both entry routes. API responses were intercepted locally. Real session creation and OAuth remain open. Build and typecheck passed, lint had 19 warnings and all 877 serial unit tests passed.
