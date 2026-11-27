# Technical decisions

| Decision | Reason | Boundary |
|---|---|---|
| Independent React/Vite/Fastify application | Matches relevant Replica starter workflow while supporting real backend services | Optional Replica Copilot canvas/Hub is not verified or required for local app |
| PostgreSQL and ordered SQL migrations | Real foreign keys, uniqueness and atomic transactions without unnecessary ORM dependency | Discovery filtering needs database/geospatial optimization for scale |
| Opaque server sessions and scrypt | Revocable authentication with no client-owned identity claims | SMTP and deployment cookie/proxy configuration require live verification |
| Canonical pair plus advisory lock | Serialize reciprocal actions and block/message races | Database uniqueness remains authoritative |
| REST persistence with socket event fan-out | Retry-safe message writes, explicit history and reconnect reload | Single-process realtime; no shared pub/sub yet |
| Precise location remains private | Support distance eligibility without leaking coordinates | Adult eligibility is self-declared DOB, not documentary verification |
| Local image decode/re-encode | Validate raster uploads and strip metadata | S3 adapter, automated moderation and lifecycle jobs are not yet implemented |
| Provider-verified sandbox entitlements | Never treat a checkout redirect as payment success | Live payments deliberately unsupported; external sandbox acceptance pending credentials |
| Project-local REA runtime | Repair compatibility without replacing system Node or rewriting working MCP registration | Launcher has machine-specific existing REA path |
| Synthetic local fixtures | Reproducible discovery/matching/chat without personal data | Seed must not run against production |

No unrelated repositories or user browser credentials are part of this application. The user subsequently requested multiple agents; backend review/tests, fixtures/browser tests and documentation were delegated while the lead integrated UI work.
