# Operational alerts

Use separate mail credentials for transactional mail and test delivery with a controlled inbox. Verify sender authentication and inbound routing after provider changes. See the private ops notes for account mappings, destinations, provider rules and escalation contacts.

Monitor readiness, job freshness, failed mail delivery, backup age, restore tests and cloud spend. Route costs via SLACK_WEBHOOK_COSTS and critical failures via SLACK_WEBHOOK_ALERTS_CRITICAL. Keep webhook values in the secret store. Send only severity, service, time and a reference to private diagnostics.

Test each route after rotation with a synthetic notification. Confirm delivery on the on-call device, including push settings. Keep automated review enabled and verify orphaned resources are decommissioned after migrations.
