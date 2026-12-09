-- Elle tahsilat: ödeme bir sporcuya bağlanır, gönderen adı ve not tutulur (artı/eksi bakiye için).
ALTER TABLE "Payment" ADD COLUMN "memberId" TEXT, ADD COLUMN "payerName" TEXT, ADD COLUMN "note" TEXT;
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Member"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "Payment_memberId_idx" ON "Payment"("memberId");
