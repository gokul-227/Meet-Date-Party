-- Passwordless only (email codes, Google, Microsoft): the legacy password column is gone.
ALTER TABLE "User" DROP COLUMN IF EXISTS "passwordHash";
