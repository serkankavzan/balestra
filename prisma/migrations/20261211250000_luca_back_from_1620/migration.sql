-- Serkan 2026-12-11 22:11: Luca 1619–1643 dosyasından yalnızca 1619 Yusuf Kaba'yı kesti.
-- 1620–1643 (24 fatura) Kesilecek'e döner; sıradaki dosya 1620 ile başlar. Yedek: arsiv14_invoice_luca.
CREATE TABLE IF NOT EXISTS arsiv14_invoice_luca AS
SELECT id, "lucaNo", "lucaExportedAt", "lucaStatus", "lucaPrevNo" FROM "Invoice"
WHERE "lucaNo" BETWEEN 'BLS2026000001620' AND 'BLS2026000001643';

UPDATE "Invoice" SET "lucaNo" = NULL, "lucaExportedAt" = NULL, "lucaStatus" = 'CUT'
WHERE "lucaNo" BETWEEN 'BLS2026000001620' AND 'BLS2026000001643';
