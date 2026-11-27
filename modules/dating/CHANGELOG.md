# Changelog

## 0.1.0 — 2026-11-27 (verified local release candidate)

- Created an isolated Pairly project and initial environment, product and architecture records.
- Inspected authorized read-only Tinder product surfaces; recorded unknowns and independent implementation choices.
- Repaired REA browser discovery using the existing browser WebSocket and added a compatible project-local Node launcher.
- Added PostgreSQL migration with account/profile, discovery, matching, messaging, notification, subscription and moderation records.
- Implemented Fastify REST/WebSocket services and connected React product screens.
- Added documentation for local operation, API contracts, database, security and release gates.

Verified22 backend tests,5 browser journeys,zero audited dependency vulnerabilities and non-root production-container smoke. Automated axe checks found zero violations across17screens;27synthetic screenshots are retained.

Final test results, screenshot inventory and remaining limitations are maintained in `DOCS/implementation-progress.md`. This version is not a production release announcement.
