# mdp-backup: nightly encrypted pg_dump of both MDP databases and both media volumes to B2 (backups/ prefix),
# with weekly database and media restore tests. Rebuild after changing backup.sh (bump MDP_BACKUP_TAG).
FROM postgres:17-alpine
RUN apk add --no-cache rclone gnupg curl tzdata
COPY backup.sh /usr/local/bin/backup.sh
# uid 1000 is the app's node user, which owns the media files (mode 600), so the read-only media mounts are readable.
# pg_dump and psql connect over the network with PGUSER, so the OS user does not matter to them.
ENV HOME=/tmp
USER 1000:1000
ENTRYPOINT ["/bin/sh", "/usr/local/bin/backup.sh"]
CMD ["loop"]
