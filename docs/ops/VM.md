# VM operations

Use the private ops notes for host inventory, login details, network policy, secret locations, storage destinations and recovery commands. Keep the application isolated from other workloads. The VM compose file defines resource limits and a private service network. Only the tunnel should provide ingress.

## Deploy and rollback

Use a reviewed revision with passing checks. Configure VM and VM_SSH_KEY_FILE privately for the workstation scripts. Verify host keys independently. Use write-env.sh with protected runtime and tunnel inputs, then verify file ownership and mode. Keep databases, storage and the tunnel running during application updates. Check readiness, version, worker progress and error rates. Retain the previous image and verify schema compatibility before rollback. Changing origins also requires checking data consistency and write ownership.

## CI deploy key

Use a dedicated restricted key with a forced command, no shell, forwarding or PTY. Configure GHCR_OWNER in the trusted server wrapper. Keep VM_DEPLOY_USER, VM_HOST, VM_KNOWN_HOSTS and VM_DEPLOY_SSH_KEY in the protected production environment. Check the image tag against the approved revision. Keep host credentials separate from registry credentials.

## Backups

Encrypt both database dumps before offsite transfer. Store BACKUP_PASSPHRASE separately from the archives. Check freshness, sizes and retention. Test restoration in isolation, verify schema and row counts and investigate every error before declaring recovery successful. Test media recovery separately.

The backup container (`ops/vm/backup/backup.sh`) also uploads both media volumes every night as encrypted tar archives next to the database dumps; files older than 35 days are deleted. It checks the newest media archives every Sunday (`restore-media`), and `restore-media-to <local|dating> <empty dir>` unpacks one for a manual recovery. After changing the script, rebuild the image with a new `MDP_BACKUP_TAG`.
