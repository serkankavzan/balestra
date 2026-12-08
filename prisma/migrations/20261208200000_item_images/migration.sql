-- AlterTable
ALTER TABLE "ChargeItem" ADD COLUMN     "imageVersion" INTEGER;

-- CreateTable
CREATE TABLE "ChargeItemImage" (
    "itemId" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "data" BYTEA NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ChargeItemImage_pkey" PRIMARY KEY ("itemId")
);

-- AddForeignKey
ALTER TABLE "ChargeItemImage" ADD CONSTRAINT "ChargeItemImage_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "ChargeItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

