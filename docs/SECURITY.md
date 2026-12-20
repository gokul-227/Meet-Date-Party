# Public repository boundaries

Publish source, permission checks, synthetic fixtures, public product URLs, secret names and generic deployment templates. Contributors should be able to run the application locally without production access.

Keep credentials, project and storage identifiers, internal addresses, network rules, access procedures, real user records, screenshots of live sessions, backup contents and incident evidence in approved private systems. See the private ops notes for the environment inventory and recovery procedures. Keep credentials in the secret manager.

Before publishing, check the entire diff including generated files, CI logs and artifacts. Use obvious placeholders in examples. Run synthetic tests against disposable databases. Keep payment and ticket activation separate from deployment. Production access requires independent review and a protected environment.

Report suspected exposure privately to the maintainer. Share the file and revision without copying sensitive values. Revoke exposed credentials immediately, review usage, rotate consumers, and assess earlier commits, artifacts, releases and forks. Deleting a value from the working tree cannot revoke it.

See [secret handling](ops/SECRETS.md), [VM operations](ops/VM.md) and [dating security](../modules/dating/SECURITY.md).

## Data shown without an account

Visitors never receive names or photos of outing hosts and members, community member lists, or the titles of private and draft events. An invite code reveals the inviter's first name only, behind a rate limit. `tests/public-audit-db.test.ts` and `tests/invites-db.test.ts` check this. See [ideas, invites and share cards](GROWTH.md).
