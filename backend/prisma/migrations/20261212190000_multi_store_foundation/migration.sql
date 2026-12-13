-- Preserve the existing supermarket as the first workspace.
CREATE TABLE "Store" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Store_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "StoreMembership" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "role" "Role" NOT NULL DEFAULT 'CASHIER',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "StoreMembership_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Store_slug_key" ON "Store"("slug");
CREATE UNIQUE INDEX "StoreMembership_storeId_userId_key" ON "StoreMembership"("storeId", "userId");
CREATE INDEX "StoreMembership_userId_active_idx" ON "StoreMembership"("userId", "active");

-- Create the legacy store using the current settings name when available.
INSERT INTO "Store" ("id", "name", "slug", "updatedAt")
SELECT 'legacy-store', COALESCE((SELECT "name" FROM "StoreSettings" WHERE "id" = 'store' LIMIT 1), 'My Supermarket'), 'legacy-store', CURRENT_TIMESTAMP;

-- Add nullable tenant keys first so all existing records can be backfilled safely.
ALTER TABLE "Category" ADD COLUMN "storeId" TEXT;
ALTER TABLE "Product" ADD COLUMN "storeId" TEXT;
ALTER TABLE "Supplier" ADD COLUMN "storeId" TEXT;
ALTER TABLE "Purchase" ADD COLUMN "storeId" TEXT;
ALTER TABLE "Sale" ADD COLUMN "storeId" TEXT;
ALTER TABLE "StockMovement" ADD COLUMN "storeId" TEXT;
ALTER TABLE "StoreSettings" ADD COLUMN "storeId" TEXT;

UPDATE "Category" SET "storeId" = 'legacy-store';
UPDATE "Product" SET "storeId" = 'legacy-store';
UPDATE "Supplier" SET "storeId" = 'legacy-store';
UPDATE "Purchase" SET "storeId" = 'legacy-store';
UPDATE "Sale" SET "storeId" = 'legacy-store';
UPDATE "StockMovement" SET "storeId" = 'legacy-store';
UPDATE "StoreSettings" SET "storeId" = 'legacy-store' WHERE "id" = 'store';

-- Existing users retain their current roles in the first store.
INSERT INTO "StoreMembership" ("id", "storeId", "userId", "role", "active")
SELECT 'legacy-membership-' || "id", 'legacy-store', "id", "role", "active"
FROM "User";

ALTER TABLE "Category" ALTER COLUMN "storeId" SET NOT NULL;
ALTER TABLE "Product" ALTER COLUMN "storeId" SET NOT NULL;
ALTER TABLE "Supplier" ALTER COLUMN "storeId" SET NOT NULL;
ALTER TABLE "Purchase" ALTER COLUMN "storeId" SET NOT NULL;
ALTER TABLE "Sale" ALTER COLUMN "storeId" SET NOT NULL;
ALTER TABLE "StockMovement" ALTER COLUMN "storeId" SET NOT NULL;
ALTER TABLE "StoreSettings" ALTER COLUMN "storeId" SET NOT NULL;

-- Replace global business-key uniqueness with per-store uniqueness.
DROP INDEX IF EXISTS "Category_name_key";
DROP INDEX IF EXISTS "Product_sku_key";
DROP INDEX IF EXISTS "Product_barcode_key";
DROP INDEX IF EXISTS "Purchase_reference_key";

CREATE UNIQUE INDEX "Category_storeId_name_key" ON "Category"("storeId", "name");
CREATE UNIQUE INDEX "Product_storeId_sku_key" ON "Product"("storeId", "sku");
CREATE UNIQUE INDEX "Product_storeId_barcode_key" ON "Product"("storeId", "barcode");
CREATE UNIQUE INDEX "Purchase_storeId_reference_key" ON "Purchase"("storeId", "reference");
CREATE UNIQUE INDEX "StoreSettings_storeId_key" ON "StoreSettings"("storeId");

CREATE INDEX "Category_storeId_idx" ON "Category"("storeId");
CREATE INDEX "Product_storeId_name_idx" ON "Product"("storeId", "name");
CREATE INDEX "Product_storeId_categoryId_idx" ON "Product"("storeId", "categoryId");
CREATE INDEX "Product_storeId_archived_idx" ON "Product"("storeId", "archived");
CREATE INDEX "Supplier_storeId_name_idx" ON "Supplier"("storeId", "name");
CREATE INDEX "Purchase_storeId_createdAt_idx" ON "Purchase"("storeId", "createdAt");
CREATE INDEX "Sale_storeId_date_idx" ON "Sale"("storeId", "date");
CREATE INDEX "StockMovement_storeId_createdAt_idx" ON "StockMovement"("storeId", "createdAt");

ALTER TABLE "Category" ADD CONSTRAINT "Category_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Product" ADD CONSTRAINT "Product_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Supplier" ADD CONSTRAINT "Supplier_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Purchase" ADD CONSTRAINT "Purchase_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Sale" ADD CONSTRAINT "Sale_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StoreSettings" ADD CONSTRAINT "StoreSettings_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StoreMembership" ADD CONSTRAINT "StoreMembership_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StoreMembership" ADD CONSTRAINT "StoreMembership_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
