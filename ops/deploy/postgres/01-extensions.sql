-- Runs once, when the social-db data volume is first initialised (docker-entrypoint-initdb.d).
-- Prisma migrations also declare these; creating them here means the app role never needs superuser.
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS pg_stat_statements;
