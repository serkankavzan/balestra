ALTER TABLE "Invoice" ADD COLUMN "lucaNo" TEXT;
ALTER TABLE "Invoice" ADD COLUMN "lucaExportedAt" TIMESTAMP(3);
CREATE UNIQUE INDEX "Invoice_lucaNo_key" ON "Invoice"("lucaNo");
