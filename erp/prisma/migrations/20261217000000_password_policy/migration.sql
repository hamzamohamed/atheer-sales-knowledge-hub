-- Password policy: force a change after an administrator sets a password, and record when it changed.
ALTER TABLE "User" ADD COLUMN "mustChangePassword" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "User" ADD COLUMN "passwordChangedAt" TIMESTAMP(3);

-- Every account that exists before this migration was created with a shared seed or admin-set password,
-- so each user must choose a personal password at their next sign-in.
UPDATE "User" SET "mustChangePassword" = true;
