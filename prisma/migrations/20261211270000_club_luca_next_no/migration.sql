ALTER TABLE "Club" ADD COLUMN "lucaNextNo" INTEGER;
ALTER TABLE "Invoice" ADD COLUMN "lucaConfirmedAt" TIMESTAMP(3);
-- Serkan 2026-12-11 22:28: bugüne kadar gönderilen tüm dosyalar Luca'da kesildi (kayıtlar doğru)
UPDATE "Invoice" SET "lucaConfirmedAt" = NOW() WHERE "lucaExportedAt" IS NOT NULL;
