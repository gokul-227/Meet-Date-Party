# Meet Date Party v4

## Resume here
Shared raspberry tokens, signed-out landing layout, launch FAQ and two Playwright checks implemented. Shell search now offers grouped suggestions and clearable recent searches. Next verify populated suggestions and finish contextual navigation, then verify the populated landing preview, auth, core workflows, settings, legal and staff tools. Keep the matrix open until every relevant state is reviewed.

Baseline commit is the parent of the route inventory commit. Evidence under portfolio-program/evidence/mdp includes 258 before captures across 129 paths (390 and 1440). Some are redirects, errors or unenrolled states, including complete-profile and dating/admin. Recapture those with appropriate fixtures and host, plus dynamic routes and boundary states, from baseline. Do not count those as verified. Local setup used npm ci, Prisma generation and migrations on an isolated PostgreSQL 18 cluster. Stop the cluster before changing dependencies.

## Decisions taken
Use a disposable local PostgreSQL 18 cluster with PostGIS. Keep existing session, age and authorization gates.

## Questions for owner
None so far.

## Verification report
0 of 177 entries closed. Reviewed landing screenshots at all seven widths and dark at 390 and 1440, with no horizontal overflow. Both landing Playwright tests passed. Shell search passed mobile and desktop Playwright checks for Escape, submission and history clearing. Reviewed all seven search screenshots on /discover after fixing the narrow mobile input. The isolated database returned no matches, so grouped populated results still need visual review. Lint passed with 19 warnings, typecheck and production build passed. Parallel Vitest runs encountered foreign key conflicts in events and social cleanup. All 877 tests across 79 files passed with `npm test -- --no-file-parallelism`. No live services used for verification.
