# mdp-backup: nightly encrypted pg_dump of both MDP databases to B2 (backups/ prefix) and a weekly restore test.
FROM postgres:17-alpine
RUN apk add --no-cache rclone gnupg curl tzdata
COPY backup.sh /usr/local/bin/backup.sh
USER postgres
ENTRYPOINT ["/bin/sh", "/usr/local/bin/backup.sh"]
CMD ["loop"]
