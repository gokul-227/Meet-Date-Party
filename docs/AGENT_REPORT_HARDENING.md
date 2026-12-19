# Public repository hardening report

## Findings and fixes

- High — configuration examples and deployment documentation contained operational infrastructure identifiers or credential-like values. Replaced with explicit placeholders and private-ops-note references across `.env.example`, `ops/`, compose files, and operational docs.
- High — CI/deploy workflows had broader trigger/permission and runner exposure. Updated workflow permissions and deployment workflow configuration; review environment protections and runner configuration in GitHub settings before enabling deployment.
- High — dating location handling could retain more than the intended city-level location. Added city normalization and tests, and aligned unified API behavior with city-only storage.
- Medium — aggregation HTTP fetcher accepted unsafe URL targets. Added URL validation and rejection of unsafe destinations.
- Medium — auth/test fixtures and public documentation had potentially guessable defaults. Replaced examples with unmistakably fake values and documented public/private boundaries in `docs/SECURITY.md`.

## Owner or server-side follow-up

- Confirm production admin host authentication, deployment environment approvals, and that no public repository workflow uses a self-hosted runner.
- Rotate any credentials that were ever committed before these edits; history remains public and is not changed here.
- Review runtime protections for photo uploads, block/report workflows, age gate, WorkOS proxy, and disabled ticket/payment integrations in the deployed environment.
- Inspect any remaining private operational details in repository history and rotate or migrate affected infrastructure identifiers as needed.

## Verification

- `npm run typecheck`: passed.
- `npm run lint`: passed with existing warnings, no errors.
- `npm test`: unable to start because Vitest received `EPERM` writing its temporary config under `node_modules/.vite-temp`. Per task instructions, coordinator must run the suite outside this sandbox. DB-backed suites may also skip without `DATABASE_URL`.
