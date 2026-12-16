/*
  Warnings:

  - You are about to drop the column `apiKeyHint` on the `ClinicSettings` table. All the data in the column will be lost.
  - You are about to drop the column `webhooksUrl` on the `ClinicSettings` table. All the data in the column will be lost.

*/
-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "MessageStatus" ADD VALUE 'Queued';
ALTER TYPE "MessageStatus" ADD VALUE 'Failed';

-- AlterTable
ALTER TABLE "AuditLog" ALTER COLUMN "actorRole" DROP NOT NULL;

-- AlterTable
ALTER TABLE "ClinicSettings" DROP COLUMN "apiKeyHint",
DROP COLUMN "webhooksUrl";
