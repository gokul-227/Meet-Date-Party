-- SEC-007 staff roles (additive). Every existing ADMIN becomes OWNER, so nobody loses access.
CREATE TYPE "StaffRole" AS ENUM ('SUPPORT', 'MODERATOR', 'ADMIN', 'OWNER');
ALTER TABLE "User" ADD COLUMN "staffRole" "StaffRole";
UPDATE "User" SET "staffRole" = 'OWNER' WHERE "role" = 'ADMIN';
