CREATE TABLE "ItemStock" (
    "itemId" TEXT NOT NULL,
    "warehouse" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ItemStock_pkey" PRIMARY KEY ("itemId","warehouse")
);
ALTER TABLE "ItemStock" ADD CONSTRAINT "ItemStock_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "ChargeItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Invoice" ADD COLUMN "itemId" TEXT;
ALTER TABLE "Invoice" ADD COLUMN "quantity" INTEGER;
ALTER TABLE "Invoice" ADD COLUMN "stockApplied" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Invoice" ADD COLUMN "stockNote" TEXT;
CREATE INDEX "Invoice_itemId_status_idx" ON "Invoice"("itemId", "status");
