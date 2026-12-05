Pending GitHub Actions workflows. Not active: GitHub Actions stays off until the owner enables it.

- CI already exists at `.github/workflows/ci.yml` ("Meet-Date-Party checks": lint, typecheck, vitest, build; npm cache; concurrency cancel-in-progress).
- `deploy.yml`: after CI passes on a push to main, triggers the Render deploy hook for that SHA, waits for `/api/version` to report it, then posts the result to Slack #deploys.

To activate (owner): see docs/ops/SECRETS.md, section "CI/deploy (pending)".
