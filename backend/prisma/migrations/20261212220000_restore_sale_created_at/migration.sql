-- Preserve the original sale timestamp where possible.
-- The legacy Sale.date is the transaction timestamp, so use it for backfill.
ALTER TABLE "Sale" ADD COLUMN IF NOT EXISTS "createdAt" TIMESTAMP(3);
UPDATE "Sale" SET "createdAt" = "date" WHERE "createdAt" IS NULL;
ALTER TABLE "Sale" ALTER COLUMN "createdAt" SET DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "Sale" ALTER COLUMN "createdAt" SET NOT NULL;
