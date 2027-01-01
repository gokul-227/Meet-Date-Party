# Architecture

React/TypeScript/Vite client; Fastify TypeScript REST and WebSocket server; PostgreSQL with SQL migrations and constraints. Server-side opaque sessions are stored hashed; scrypt password hashes; same-origin cookie authentication with Origin enforcement for mutations and sockets. All conversation operations require an active match and no blocks. A canonical ordered user pair uniquely identifies a match; advisory transaction locks serialize pair mutations. Local media is decoded/re-encoded with Sharp, served only through authorized API; production storage can use S3. Mail uses SMTP and an explicit local outbox adapter; a typed billing-provider abstraction with Stripe sandbox checkout and signed idempotent webhooks control paid entitlements. No client-side payment success grants access.

Replica's minimal React/Vite workflow is adapted for independent production services; its Vite configuration is retained with MIT attribution in vendor/. Copilot canvas/Hub are optional and are not configured by this Codex session.

Photo uploads stay in local storage and start pending. The optional local worker and audited manual review are described in [Photo checks](../../docs/ops/PHOTO_CHECKS.md).
