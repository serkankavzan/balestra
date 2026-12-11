-- Serkan 2026-12-11 22:23: Luca 1620–1644 dosyasından yalnızca 1620 Öykü Karagözlü'yü kesti.
-- 1621–1644 Kesilecek'e döner; sıradaki dosya 1621 ile başlar. Yedek: arsiv15_invoice_luca.
CREATE TABLE IF NOT EXISTS arsiv15_invoice_luca AS
SELECT id, "lucaNo", "lucaExportedAt", "lucaStatus", "lucaPrevNo" FROM "Invoice"
WHERE "lucaNo" BETWEEN 'BLS2026000001621' AND 'BLS2026000001699';

UPDATE "Invoice" SET "lucaNo" = NULL, "lucaExportedAt" = NULL, "lucaStatus" = 'CUT'
WHERE "lucaNo" BETWEEN 'BLS2026000001621' AND 'BLS2026000001699';
