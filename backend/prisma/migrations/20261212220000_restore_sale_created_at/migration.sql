-- Restore the Sale.createdAt field that Prisma detected as missing.
-- Existing sales use their original sale date as the safest available fallback.
ALTER TABLE "Sale" ADD COLUMN IF NOT EXISTS "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
UPDATE "Sale" SET "createdAt" = "date" WHERE "createdAt" IS NULL;
