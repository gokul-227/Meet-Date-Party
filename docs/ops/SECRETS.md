# Secrets and deployment

Infisical is the source of truth. See the private ops notes for project identifiers, paths, rotation history, consumer inventory and recovery contacts. The examples list configuration names. Keep runtime, build, edge, monitoring and backup identities separate with access scoped to their tasks.

## Rotation

Inventory all consumers first. Generate replacement credentials with the provider or a secure random generator. Update the private store, roll consumers, verify health and revoke old credentials. If compromise is suspected, revoke immediately and investigate access logs. Preserve access to historical encrypted backups through controlled key escrow.

Verify that the edge requires authentication for job requests and excludes authenticated and private responses from caching. Use a protected production environment for deploys. Never pass secrets as image build arguments or publish environment dumps.
