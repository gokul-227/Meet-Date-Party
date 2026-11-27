# Known limitations and acceptance gaps

This file records material gaps rather than treating generated files as completed phases.

## External acceptance

- No real-user deployment is verified. HTTPS/proxy, SMTP sender/delivery, backup restore, monitoring and operational moderation remain release gates.
- Stripe sandbox keys/prices/webhook secret are not configured by default. Checkout intentionally returns unavailable rather than fabricating payment. No provider-verified subscription lifecycle is claimed yet. Live billing is deliberately rejected.
- REA browser target listing and passive inspection work; optional native analysis engines are unnecessary for this task and remain unconfigured. The local REA wrapper is machine-specific.
- Replica development guidance/configuration is adapted, but Copilot canvas/Hub preview/publishing is not configured or verified.

## Research

Reference onboarding, populated messages, mutual match, purchases, mobile pixel measurements and engagement behavior were not exercised on the personal account. Read-only research covers available navigation, profile editor, discovery controls, settings and safety entry points. These unknowns remain explicit; Pairly behavior is independently specified.

## Implementation / scale

- Websocket fan-out and rate limiting are process-local. Horizontal deployment requires shared pub/sub and distributed abuse controls.
- Discovery filters candidate rows in process; large-scale pagination/geospatial query efficiency and load acceptance remain unverified.
- Media uses persistent local files; S3-compatible storage remains integration work. A typed photo-moderation HTTP adapter and audited manual admin review are implemented; without a configured provider, development approves uploads while production leaves them pending. A real moderation service has not been acceptance-tested.
- Identity verification badge presentation exists, but documentary identity/age verification is not implemented. Birthday eligibility is self-declared.
- Account deletion anonymizes/hides/revokes access; historical messages, safety/billing records and media retention need an explicit policy and cleanup jobs.
- A normalized interests taxonomy exists as an extension, while the current API uses a profile array.
- No push/email notification delivery or background job queue is implemented; notification center and realtime events are local application functionality.
- The API documentation describes current implementation; automated schema/contract generation and compatibility checks should be added before public API release.

## Verification pending

Backend acceptance passed22/22; browser journeys passed5/5 in20.7s, including17 automated accessibility screen checks with zero violations. Manual keyboard/screen-reader and full accessibility conformance remain separate review work. Screenshot paths and final evidence are in implementation progress. The initial five dependency vulnerabilities were addressed by direct package upgrades; a fresh `npm audit --json` returned zero vulnerabilities. Re-run after future dependency changes.
