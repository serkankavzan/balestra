-- CreateTable
CREATE TABLE "ChargeItem" (
    "id" TEXT NOT NULL,
    "clubId" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "price" DECIMAL(12,2),
    "sort" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "ChargeItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ChargeItem_clubId_category_idx" ON "ChargeItem"("clubId", "category");

-- CreateIndex
CREATE UNIQUE INDEX "ChargeItem_clubId_category_name_key" ON "ChargeItem"("clubId", "category", "name");

-- AddForeignKey
ALTER TABLE "ChargeItem" ADD CONSTRAINT "ChargeItem_clubId_fkey" FOREIGN KEY ("clubId") REFERENCES "Club"("id") ON DELETE CASCADE ON UPDATE CASCADE;

